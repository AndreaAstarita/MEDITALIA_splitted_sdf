/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 * @NModuleScope SameAccount
 */
define(['N/record', 'N/search'], function(record, search) {

    function beforeSubmit(context) {
        return;
    }

    function afterSubmit(context) {
        try {
            var currentRecord = context.newRecord;
            var recordType = currentRecord.type;
            var recordId = currentRecord.id;

            log.debug('After Submit - Record Type', recordType);

            // Gestione per Invoice
            if (recordType === record.Type.INVOICE) {
                processInvoice(recordId, context);
            }
            
            // Gestione per Item Fulfillment
            if (recordType === record.Type.ITEM_FULFILLMENT) {
                processItemFulfillment(recordId, context);
            }

        } catch (e) {
            log.error('Error in afterSubmit', e.toString());
        }
    }

    // --- FUNZIONI PRINCIPALI ---

    function processInvoice(invoiceId, context) {
        var currentRecord = record.load({
            type: record.Type.INVOICE,
            id: invoiceId,
            isDynamic: false
        });

        var createdFrom = currentRecord.getValue({ fieldId: 'createdfrom' });
        var lineCount = currentRecord.getLineCount({ sublistId: 'item' });

        log.debug('Processing Invoice', 'Lines: ' + lineCount + ', Created From: ' + createdFrom);

        var itemFulfillmentMap = null;
        if (createdFrom) {
            itemFulfillmentMap = getItemFulfillmentDataByInventoryNumber(createdFrom);
        }

        for (var i = 0; i < lineCount; i++) {
            processInventoryDetailLine(currentRecord, i, itemFulfillmentMap);
        }

        currentRecord.save();

        if (createdFrom) {
            var itemFulfillmentIds = getItemFulfillmentIds(createdFrom);

            itemFulfillmentIds.forEach(function(ifId) {
                record.submitFields({
                    type: record.Type.ITEM_FULFILLMENT,
                    id: ifId,
                    values: {
                        'custbody_xxns_ifassociatoinvoice': true
                    }
                });
            });
        }
    }

    function processItemFulfillment(fulfillmentId, context) {
        var currentRecord = record.load({
            type: record.Type.ITEM_FULFILLMENT,
            id: fulfillmentId,
            isDynamic: false
        });

        var createdFrom = currentRecord.getValue({ fieldId: 'createdfrom' });
        var lineCount = currentRecord.getLineCount({ sublistId: 'item' });

        log.debug('Processing Item Fulfillment', 'Lines: ' + lineCount + ', Created From: ' + createdFrom);

        for (var i = 0; i < lineCount; i++) {
            processInventoryDetailLine(currentRecord, i, null);
        }

        currentRecord.save();
    }

    function processInventoryDetailLine(currentRecord, lineIndex, itemFulfillmentMap) {
        var hasInventoryDetail = currentRecord.getSublistValue({
            sublistId: 'item',
            fieldId: 'inventorydetailavail',
            line: lineIndex
        });

        var matchedDocNumbers = [];
        var matchedDates = [];
        var serialLotNumbers = [];
        var expirationDates = [];
        var quantities = [];

        if (hasInventoryDetail === 'T' || hasInventoryDetail === true) {

            var inventoryDetailSubrecord = currentRecord.getSublistSubrecord({
                sublistId: 'item',
                fieldId: 'inventorydetail',
                line: lineIndex
            });

            if (inventoryDetailSubrecord) {
                var inventoryLineCount = inventoryDetailSubrecord.getLineCount({
                    sublistId: 'inventoryassignment'
                });

                for (var j = 0; j < inventoryLineCount; j++) {

                    var serialLot = inventoryDetailSubrecord.getSublistText({
                        sublistId: 'inventoryassignment',
                        fieldId: 'issueinventorynumber',
                        line: j
                    });

                    var expDate = inventoryDetailSubrecord.getSublistValue({
                        sublistId: 'inventoryassignment',
                        fieldId: 'expirationdate',
                        line: j
                    });

                    var qty = inventoryDetailSubrecord.getSublistValue({
                        sublistId: 'inventoryassignment',
                        fieldId: 'quantity',
                        line: j
                    });

                    if (serialLot) {
                        serialLotNumbers.push(serialLot);

                        if (itemFulfillmentMap && itemFulfillmentMap[serialLot]) {
                            itemFulfillmentMap[serialLot].forEach(function(entry) {

                                if (matchedDocNumbers.indexOf(entry.doc) === -1) {
                                    matchedDocNumbers.push(entry.doc);
                                }

                                matchedDates.push(formatDate(entry.date));
                            });
                        }
                    }

                    if (expDate) {
                        expirationDates.push(formatDate(expDate));
                    }

                    if (qty) {
                        quantities.push(qty);
                    }
                }

                // Imposta i valori per le colonne custom
                currentRecord.setSublistValue({
                    sublistId: 'item',
                    fieldId: 'custcolxxns_inv_detail_serial_lot_num',
                    line: lineIndex,
                    value: serialLotNumbers.join('\n')
                });

                currentRecord.setSublistValue({
                    sublistId: 'item',
                    fieldId: 'custcolxxns_inv_detail_exp_date',
                    line: lineIndex,
                    value: expirationDates.join('\n')
                });

                currentRecord.setSublistValue({
                    sublistId: 'item',
                    fieldId: 'custcol_xxns_inv_detail_quantity',
                    line: lineIndex,
                    value: quantities.join('\n')
                });

                if (itemFulfillmentMap && matchedDocNumbers.length > 0) {
                    currentRecord.setSublistValue({
                        sublistId: 'item',
                        fieldId: 'custcol_xxns_inventory_detail_if',
                        line: lineIndex,
                        value: matchedDocNumbers.join('\n')
                    });

                    currentRecord.setSublistValue({
                        sublistId: 'item',
                        fieldId: 'custcol_xxns_inventory_detail_if_tran',
                        line: lineIndex,
                        value: matchedDates.join('\n')
                    });

                } else {
                    currentRecord.setSublistValue({
                        sublistId: 'item',
                        fieldId: 'custcol_xxns_inventory_detail_if',
                        line: lineIndex,
                        value: ''
                    });

                    currentRecord.setSublistValue({
                        sublistId: 'item',
                        fieldId: 'custcol_xxns_inventory_detail_if_tran',
                        line: lineIndex,
                        value: ''
                    });
                }
            }

        } else {
            // Pulisci i campi se non ci sono dettagli inventario
            clearInventoryDetailFields(currentRecord, lineIndex);
        }
    }

    function clearInventoryDetailFields(currentRecord, lineIndex) {
        currentRecord.setSublistValue({
            sublistId: 'item',
            fieldId: 'custcolxxns_inv_detail_serial_lot_num',
            line: lineIndex,
            value: ''
        });

        currentRecord.setSublistValue({
            sublistId: 'item',
            fieldId: 'custcolxxns_inv_detail_exp_date',
            line: lineIndex,
            value: ''
        });

        currentRecord.setSublistValue({
            sublistId: 'item',
            fieldId: 'custcol_xxns_inv_detail_quantity',
            line: lineIndex,
            value: ''
        });

        currentRecord.setSublistValue({
            sublistId: 'item',
            fieldId: 'custcol_xxns_inventory_detail_if',
            line: lineIndex,
            value: ''
        });

        currentRecord.setSublistValue({
            sublistId: 'item',
            fieldId: 'custcol_xxns_inventory_detail_if_tran',
            line: lineIndex,
            value: ''
        });
    }

    // --- FUNZIONI DI SUPPORTO ---

    function getItemFulfillmentDataByInventoryNumber(createdFromId) {
        var inventoryNumberMap = {};

        if (!createdFromId) return inventoryNumberMap;

        try {
            var customSearch = search.load({
                id: 'customsearch_xxns_inventoryitemvalueto_2'
            });

            customSearch.filters.push(search.createFilter({
                name: 'createdfrom',
                join: 'transaction',
                operator: search.Operator.ANYOF,
                values: [createdFromId]
            }));

            customSearch.run().each(function(result) {
                var inventoryNumberText = result.getText({ name: 'inventorynumber' });
                var docNumber = result.getValue({ name: 'tranid', join: 'transaction' });
                var tranDate = result.getValue({ name: 'trandate', join: 'transaction' });

                if (inventoryNumberText && docNumber) {
                    if (!inventoryNumberMap[inventoryNumberText]) {
                        inventoryNumberMap[inventoryNumberText] = [];
                    }

                    inventoryNumberMap[inventoryNumberText].push({
                        doc: docNumber,
                        date: tranDate
                    });
                }

                return true;
            });

        } catch (e) {
            log.error('Error in getItemFulfillmentDataByInventoryNumber', e.toString());
        }
        log.debug("inventoryNumberMap",inventoryNumberMap)
        return inventoryNumberMap;
    }

    function getItemFulfillmentIds(createdFromId) {
        var ifIds = [];

        try {
            var customSearch = search.load({
                id: 'customsearch_xxns_inventoryitemvalueto_2'
            });

            customSearch.filters.push(search.createFilter({
                name: 'createdfrom',
                join: 'transaction',
                operator: search.Operator.ANYOF,
                values: [createdFromId]
            }));

            customSearch.run().each(function(result) {
                var ifInternalId = result.getValue({
                    name: 'internalid',
                    join: 'transaction'
                });

                if (ifInternalId && ifIds.indexOf(ifInternalId) === -1) {
                    ifIds.push(ifInternalId);
                }

                return true;
            });

        } catch (e) {
            log.error('Error in getItemFulfillmentIds', e.toString());
        }

        return ifIds;
    }

    function formatDate(date) {
        if (!date) return '';

        if (date instanceof Date) {
            var d = ('0' + date.getDate()).slice(-2);
            var m = ('0' + (date.getMonth() + 1)).slice(-2);
            var y = date.getFullYear();
            return d + '/' + m + '/' + y;
        }

        return date.toString();
    }

    return {
        beforeSubmit: beforeSubmit,
        afterSubmit: afterSubmit
    };
});