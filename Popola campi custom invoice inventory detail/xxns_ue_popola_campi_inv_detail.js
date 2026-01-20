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
        var currentRecord = context.newRecord;

        var createdFrom = currentRecord.getValue({ fieldId: 'createdfrom' });
        var lineCount = currentRecord.getLineCount({ sublistId: 'item' });

        log.debug('Processing Invoice', 'Lines: ' + lineCount + ', Created From: ' + createdFrom);

        var itemFulfillmentMap = null;
        if (createdFrom) {
            itemFulfillmentMap = getItemFulfillmentDataByInventoryNumber(createdFromId);
            log.debug('ItemFulfillmentMap Keys', Object.keys(itemFulfillmentMap).join(', '));
        }

        var editableRecord = record.load({
            type: record.Type.INVOICE,
            id: invoiceId,
            isDynamic: true
        });

        for (var i = 0; i < lineCount; i++) {
            processInventoryDetailLine(editableRecord, i, itemFulfillmentMap);
        }

        log.audit('Saving Invoice', 'Invoice ID: ' + invoiceId);
        editableRecord.save();
        log.audit('Invoice Saved Successfully', 'Invoice ID: ' + invoiceId);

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
            isDynamic: true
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
        currentRecord.selectLine({
            sublistId: 'item',
            line: lineIndex
        });

        var hasInventoryDetail = currentRecord.getCurrentSublistValue({
            sublistId: 'item',
            fieldId: 'inventorydetailavail'
        });

        log.debug('Processing Line ' + lineIndex, 'Has Inventory Detail: ' + hasInventoryDetail);

        var matchedDocNumbers = [];
        var matchedDates = [];
        var serialLotNumbers = [];
        var expirationDates = [];
        var quantities = [];

        if (hasInventoryDetail === 'T' || hasInventoryDetail === true) {

            var inventoryDetailSubrecord = currentRecord.getCurrentSublistSubrecord({
                sublistId: 'item',
                fieldId: 'inventorydetail'
            });

            log.debug("inventoryDetailSubrecord", inventoryDetailSubrecord)

            if (inventoryDetailSubrecord) {
                var inventoryLineCount = inventoryDetailSubrecord.getLineCount({
                    sublistId: 'inventoryassignment'
                });

                log.debug('Line ' + lineIndex, 'Inventory Assignment Count: ' + inventoryLineCount);

                for (var j = 0; j < inventoryLineCount; j++) {

                    inventoryDetailSubrecord.selectLine({
                        sublistId: 'inventoryassignment',
                        line: j
                    });

                    var serialLotId = inventoryDetailSubrecord.getCurrentSublistValue({
                        sublistId: 'inventoryassignment',
                        fieldId: 'issueinventorynumber'
                    });

                    var serialLotText = inventoryDetailSubrecord.getCurrentSublistText({
                        sublistId: 'inventoryassignment',
                        fieldId: 'issueinventorynumber'
                    });

                    var expDate = inventoryDetailSubrecord.getCurrentSublistValue({
                        sublistId: 'inventoryassignment',
                        fieldId: 'expirationdate'
                    });

                    var qty = inventoryDetailSubrecord.getCurrentSublistValue({
                        sublistId: 'inventoryassignment',
                        fieldId: 'quantity'
                    });

                    log.debug('Inventory Assignment ' + j, 
                        'SerialLotId: ' + serialLotId + 
                        ', SerialLotText: ' + serialLotText + 
                        ', Qty: ' + qty);

                    // Aggiungi i dati base trovati nell'inventory detail
                    if (serialLotText) {
                        serialLotNumbers.push(serialLotText);
                    }

                    if (expDate) {
                        expirationDates.push(formatDate(expDate));
                    }

                    if (qty) {
                        quantities.push(String(qty));
                    }

                    // Match con la mappa solo per IF e date transazione
                    if (serialLotId && itemFulfillmentMap) {
                        var serialLotKey = String(serialLotId);
                        
                        log.debug('Checking Map', 'Looking for key: ' + serialLotKey + 
                            ', Map has key: ' + itemFulfillmentMap.hasOwnProperty(serialLotKey));

                        if (itemFulfillmentMap[serialLotKey]) {
                            itemFulfillmentMap[serialLotKey].forEach(function(entry) {
                                if (matchedDocNumbers.indexOf(entry.doc) === -1) {
                                    matchedDocNumbers.push(entry.doc);
                                }
                                matchedDates.push(formatDate(entry.date));
                            });
                            
                            log.debug('Match Found', 'For ' + serialLotKey + ': ' + 
                                JSON.stringify(itemFulfillmentMap[serialLotKey]));
                        } else {
                            log.debug('No Match', 'Key ' + serialLotKey + ' not found in map');
                        }
                    }
                }

                log.debug('Line ' + lineIndex + ' - Data to Set', 
                    'Serial/Lots: [' + serialLotNumbers.join(', ') + '], ' +
                    'Quantities: [' + quantities.join(', ') + '], ' +
                    'Exp Dates: [' + expirationDates.join(', ') + '], ' +
                    'Doc Numbers: [' + matchedDocNumbers.join(', ') + ']');

                // Imposta i valori per le colonne custom
                try {
                    var serialLotValue = serialLotNumbers.join('\n');
                    log.debug('Setting Serial/Lot', 'Line: ' + lineIndex + ', Value: "' + serialLotValue + '"');
                    currentRecord.setCurrentSublistValue({
                        sublistId: 'item',
                        fieldId: 'custcolxxns_inv_detail_serial_lot_num',
                        value: serialLotValue
                    });
                    log.audit('Serial/Lot Set Successfully', 'Line: ' + lineIndex);
                } catch (e) {
                    log.error('Error Setting Serial/Lot', 'Line: ' + lineIndex + ', Error: ' + e.toString());
                }

                try {
                    var expDateValue = expirationDates.join('\n');
                    log.debug('Setting Exp Date', 'Line: ' + lineIndex + ', Value: "' + expDateValue + '"');
                    currentRecord.setCurrentSublistValue({
                        sublistId: 'item',
                        fieldId: 'custcolxxns_inv_detail_exp_date',
                        value: expDateValue
                    });
                    log.audit('Exp Date Set Successfully', 'Line: ' + lineIndex);
                } catch (e) {
                    log.error('Error Setting Exp Date', 'Line: ' + lineIndex + ', Error: ' + e.toString());
                }

                try {
                    var qtyValue = quantities.join('\n');
                    log.debug('Setting Quantity', 'Line: ' + lineIndex + ', Value: "' + qtyValue + '"');
                    currentRecord.setCurrentSublistValue({
                        sublistId: 'item',
                        fieldId: 'custcol_xxns_inv_detail_quantity',
                        value: qtyValue
                    });
                    log.audit('Quantity Set Successfully', 'Line: ' + lineIndex);
                } catch (e) {
                    log.error('Error Setting Quantity', 'Line: ' + lineIndex + ', Error: ' + e.toString());
                }

                // MODIFICA CRITICA: Imposta SEMPRE i campi IF, anche se vuoti
                // Questo assicura che valori obsoleti vengano rimossi
                try {
                    var docValue = matchedDocNumbers.length > 0 ? matchedDocNumbers.join('\n') : '';
                    log.debug('Setting IF Doc Numbers', 'Line: ' + lineIndex + ', Value: "' + docValue + '"');
                    currentRecord.setCurrentSublistValue({
                        sublistId: 'item',
                        fieldId: 'custcol_xxns_inventory_detail_if',
                        value: docValue
                    });
                    log.audit('IF Doc Numbers Set Successfully', 'Line: ' + lineIndex);
                } catch (e) {
                    log.error('Error Setting IF Doc Numbers', 'Line: ' + lineIndex + ', Error: ' + e.toString());
                }

                try {
                    var dateValue = matchedDates.length > 0 ? matchedDates.join('\n') : '';
                    log.debug('Setting IF Dates', 'Line: ' + lineIndex + ', Value: "' + dateValue + '"');
                    currentRecord.setCurrentSublistValue({
                        sublistId: 'item',
                        fieldId: 'custcol_xxns_inventory_detail_if_tran',
                        value: dateValue
                    });
                    log.audit('IF Dates Set Successfully', 'Line: ' + lineIndex);
                } catch (e) {
                    log.error('Error Setting IF Dates', 'Line: ' + lineIndex + ', Error: ' + e.toString());
                }
            }

        } else {
            log.debug('Line ' + lineIndex, 'No inventory detail - clearing fields');
            clearInventoryDetailFields(currentRecord, lineIndex);
        }

        currentRecord.commitLine({
            sublistId: 'item'
        });
    }

    function clearInventoryDetailFields(currentRecord, lineIndex) {
        currentRecord.setCurrentSublistValue({
            sublistId: 'item',
            fieldId: 'custcolxxns_inv_detail_serial_lot_num',
            value: ''
        });

        currentRecord.setCurrentSublistValue({
            sublistId: 'item',
            fieldId: 'custcolxxns_inv_detail_exp_date',
            value: ''
        });

        currentRecord.setCurrentSublistValue({
            sublistId: 'item',
            fieldId: 'custcol_xxns_inv_detail_quantity',
            value: ''
        });

        currentRecord.setCurrentSublistValue({
            sublistId: 'item',
            fieldId: 'custcol_xxns_inventory_detail_if',
            value: ''
        });

        currentRecord.setCurrentSublistValue({
            sublistId: 'item',
            fieldId: 'custcol_xxns_inventory_detail_if_tran',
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
                var inventoryNumberId = result.getValue({ name: 'inventorynumber' });
                var inventoryNumberText = result.getText({ name: 'inventorynumber' });
                var docNumber = result.getValue({ name: 'tranid', join: 'transaction' });
                var tranDate = result.getValue({ name: 'trandate', join: 'transaction' });

                var mapKey = String(inventoryNumberId);

                if (inventoryNumberId && docNumber) {
                    if (!inventoryNumberMap[mapKey]) {
                        inventoryNumberMap[mapKey] = [];
                    }

                    inventoryNumberMap[mapKey].push({
                        doc: docNumber,
                        date: tranDate,
                        text: inventoryNumberText
                    });
                }

                return true;
            });

        } catch (e) {
            log.error('Error in getItemFulfillmentDataByInventoryNumber', e.toString());
        }
        
        log.debug("inventoryNumberMap", JSON.stringify(inventoryNumberMap));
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