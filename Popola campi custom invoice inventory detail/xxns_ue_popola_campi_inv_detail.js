/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 * @NModuleScope SameAccount
 */
define(['N/record', 'N/search'], function(record, search) {
    
    /**
     * Function che si esegue prima del salvataggio dell'invoice (solo alla creazione)
     * @param {Object} context
     */
    function beforeSubmit(context) {
        try {
            // Esegui solo in modalità CREATE
            if (context.type !== context.UserEventType.CREATE) {
                return;
            }
            
            var currentRecord = context.newRecord;
            var lineCount = currentRecord.getLineCount({ sublistId: 'item' });
            var createdFrom = currentRecord.getValue({ fieldId: 'createdfrom' });
            
            log.debug('Processing Invoice', 'Total lines: ' + lineCount + ', Created From: ' + createdFrom);
            
            // Esegui la search per recuperare gli Item Fulfillment collegati con i loro inventory numbers
            var itemFulfillmentMap = getItemFulfillmentDataByInventoryNumber(createdFrom);
            
            log.debug('IF Map Retrieved', JSON.stringify(itemFulfillmentMap));
            
            // Itera su tutte le linee dell'invoice
            for (var i = 0; i < lineCount; i++) {
                
                var lineInventoryNumbers = [];
                var matchedDocNumbers = [];
                
                // Verifica se l'item ha inventory detail
                var hasInventoryDetail = currentRecord.getSublistValue({
                    sublistId: 'item',
                    fieldId: 'inventorydetailavail',
                    line: i
                });
                
                if (hasInventoryDetail === 'T' || hasInventoryDetail === true) {
                    
                    // Array per raccogliere i dati
                    var serialLotNumbers = [];
                    var expirationDates = [];
                    var quantities = [];
                    
                    // Accedi al subrecord inventory detail
                    var inventoryDetailSubrecord = currentRecord.getSublistSubrecord({
                        sublistId: 'item',
                        fieldId: 'inventorydetail',
                        line: i
                    });
                    
                    if (inventoryDetailSubrecord) {
                        var inventoryLineCount = inventoryDetailSubrecord.getLineCount({
                            sublistId: 'inventoryassignment'
                        });
                        
                        log.debug('Inventory Detail', 'Line ' + i + ' has ' + inventoryLineCount + ' inventory assignments');
                        
                        // Itera su tutte le linee dell'inventory detail
                        for (var j = 0; j < inventoryLineCount; j++) {
                            
                            // Preleva i dati usando getSublistText per il Serial/Lot Number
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
                            
                            // Aggiungi ai rispettivi array
                            if (serialLot) {
                                serialLotNumbers.push(serialLot);
                                lineInventoryNumbers.push(serialLot);
                                
                                // Log del valore recuperato dall'invoice
                                log.debug('Invoice Inventory Number', {
                                    line: i,
                                    assignmentLine: j,
                                    serialLot: serialLot,
                                    type: typeof serialLot
                                });
                                
                                // Cerca i Document Numbers degli IF che hanno questo inventory number
                                if (itemFulfillmentMap[serialLot]) {
                                    log.debug('Match Found!', {
                                        inventoryNumber: serialLot,
                                        matchedIFs: itemFulfillmentMap[serialLot].join(', ')
                                    });
                                    
                                    itemFulfillmentMap[serialLot].forEach(function(docNum) {
                                        if (matchedDocNumbers.indexOf(docNum) === -1) {
                                            matchedDocNumbers.push(docNum);
                                        }
                                    });
                                } else {
                                    log.debug('No Match Found', {
                                        inventoryNumber: serialLot,
                                        availableKeys: Object.keys(itemFulfillmentMap).join(', ')
                                    });
                                }
                            }
                            
                            if (expDate) {
                                // Formatta la data se necessario
                                var formattedDate = formatDate(expDate);
                                expirationDates.push(formattedDate);
                            }
                            
                            if (qty) {
                                quantities.push(qty);
                            }
                        }
                        
                        // Imposta i valori nei campi custom con a capo tra i valori
                        currentRecord.setSublistValue({
                            sublistId: 'item',
                            fieldId: 'custcolxxns_inv_detail_serial_lot_num',
                            line: i,
                            value: serialLotNumbers.join('\n')
                        });
                        
                        currentRecord.setSublistValue({
                            sublistId: 'item',
                            fieldId: 'custcolxxns_inv_detail_exp_date',
                            line: i,
                            value: expirationDates.join('\n')
                        });
                        
                        currentRecord.setSublistValue({
                            sublistId: 'item',
                            fieldId: 'custcol_xxns_inv_detail_quantity',
                            line: i,
                            value: quantities.join('\n')
                        });
                        
                        // Imposta i Document Numbers degli Item Fulfillment corrispondenti
                        if (matchedDocNumbers.length > 0) {
                            currentRecord.setSublistValue({
                                sublistId: 'item',
                                fieldId: 'custcol_xxns_inventory_detail_if',
                                line: i,
                                value: matchedDocNumbers.join('\n')
                            });
                            
                            log.debug('Set IF Doc Numbers for Line ' + i, {
                                inventoryNumbers: lineInventoryNumbers.join(', '),
                                ifDocNumbers: matchedDocNumbers.join(', ')
                            });
                        }
                        
                        log.debug('Updated Line ' + i, {
                            serialLot: serialLotNumbers.join(', '),
                            expDates: expirationDates.join(', '),
                            quantities: quantities.join(', '),
                            ifDocs: matchedDocNumbers.join(', ')
                        });
                    }
                } else {
                    // Se non ci sono inventory details, pulisci i campi custom
                    currentRecord.setSublistValue({
                        sublistId: 'item',
                        fieldId: 'custcolxxns_inv_detail_serial_lot_num',
                        line: i,
                        value: ''
                    });
                    
                    currentRecord.setSublistValue({
                        sublistId: 'item',
                        fieldId: 'custcolxxns_inv_detail_exp_date',
                        line: i,
                        value: ''
                    });
                    
                    currentRecord.setSublistValue({
                        sublistId: 'item',
                        fieldId: 'custcol_xxns_inv_detail_quantity',
                        line: i,
                        value: ''
                    });
                    
                    currentRecord.setSublistValue({
                        sublistId: 'item',
                        fieldId: 'custcol_xxns_inventory_detail_if',
                        line: i,
                        value: ''
                    });
                }
            }
            
        } catch (e) {
            log.error('Error in beforeSubmit', e.toString());
        }
    }
    
    /**
     * Function che si esegue dopo il salvataggio dell'invoice (solo alla creazione)
     * @param {Object} context
     */
    function afterSubmit(context) {
        try {
            // Esegui solo in modalità CREATE
            if (context.type !== context.UserEventType.CREATE) {
                return;
            }
            
            var currentRecord = context.newRecord;
            var createdFrom = currentRecord.getValue({ fieldId: 'createdfrom' });
            
            if (!createdFrom) {
                log.debug('No Created From', 'Invoice not created from another record');
                return;
            }
            
            log.debug('After Submit - Processing', 'Created From: ' + createdFrom);
            
            // Recupera gli Internal ID degli Item Fulfillment dalla search
            var itemFulfillmentIds = getItemFulfillmentIds(createdFrom);
            log.debug("itemFulfillmentIds",itemFulfillmentIds)
            
            // Aggiorna ogni Item Fulfillment impostando il flag a true
            itemFulfillmentIds.forEach(function(ifId) {
                try {
                    record.submitFields({
                        type: record.Type.ITEM_FULFILLMENT,
                        id: ifId,
                        values: {
                            'custbody_xxns_ifassociatoinvoice': true
                        }
                    });
                    
                    log.debug('Updated Item Fulfillment', 'ID: ' + ifId + ' - Flag set to true');
                    
                } catch (e) {
                    log.error('Error updating Item Fulfillment ' + ifId, e.toString());
                }
            });
            
        } catch (e) {
            log.error('Error in afterSubmit', e.toString());
        }
    }
    
    /**
     * Recupera i dati degli Item Fulfillment dalla saved search mappati per inventory number
     * @param {Number} createdFromId - ID del record da cui è stato creato l'invoice
     * @returns {Object} Map con inventoryNumber come chiave e array di docNumbers come valore
     */
    function getItemFulfillmentDataByInventoryNumber(createdFromId) {
        var inventoryNumberMap = {};
        
        if (!createdFromId) {
            return inventoryNumberMap;
        }
        
        try {
            var customSearch = search.load({
                id: 'customsearch_xxns_inventoryitemvalueto_2'
            });
            
            // Aggiungi filtro per Created From
            customSearch.filters.push(search.createFilter({
                name: 'createdfrom',
                join: 'transaction',
                operator: search.Operator.ANYOF,
                values: [createdFromId]
            }));
            
            customSearch.run().each(function(result) {
                
                // Recupera l'Inventory Number - USA getText per ottenere il valore testuale
                var inventoryNumberText = result.getText({
                    name: 'inventorynumber'
                });
                
                var inventoryNumberValue = result.getValue({
                    name: 'inventorynumber'
                });
                
                // Recupera il Document Number dell'IF
                var docNumber = result.getValue({
                    name: 'tranid',
                    join: 'transaction'
                });
                
                // Log dettagliato di ogni risultato della search
                log.debug('Search Result', {
                    inventoryNumberText: inventoryNumberText,
                    inventoryNumberValue: inventoryNumberValue,
                    docNumber: docNumber
                });
                
                // Usa il valore TEXT dell'inventory number
                if (inventoryNumberText && docNumber) {
                    // Inizializza l'array per questo inventory number se non esiste
                    if (!inventoryNumberMap[inventoryNumberText]) {
                        inventoryNumberMap[inventoryNumberText] = [];
                    }
                    
                    // Aggiungi il docNumber se non è già presente
                    if (inventoryNumberMap[inventoryNumberText].indexOf(docNumber) === -1) {
                        inventoryNumberMap[inventoryNumberText].push(docNumber);
                    }
                }
                
                return true; // Continua la ricerca
            });
            
            log.debug('Inventory Number Map Created', JSON.stringify(inventoryNumberMap));
            
        } catch (e) {
            log.error('Error in getItemFulfillmentDataByInventoryNumber', e.toString());
        }
        
        return inventoryNumberMap;
    }
    
    /**
     * Recupera gli Internal ID degli Item Fulfillment dalla saved search
     * @param {Number} createdFromId - ID del record da cui è stato creato l'invoice
     * @returns {Array} Array di Internal ID degli Item Fulfillment
     */
    function getItemFulfillmentIds(createdFromId) {
        var ifIds = [];
        
        try {
            var customSearch = search.load({
                id: 'customsearch_xxns_inventoryitemvalueto_2'
            });
            
            // Aggiungi filtro per Created From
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
                
                // Aggiungi l'ID solo se non è già presente nell'array
                if (ifInternalId && ifIds.indexOf(ifInternalId) === -1) {
                    ifIds.push(ifInternalId);
                }
                
                return true; // Continua la ricerca
            });
            
            log.debug('Item Fulfillment IDs Retrieved', ifIds.join(', '));
            
        } catch (e) {
            log.error('Error in getItemFulfillmentIds', e.toString());
        }
        
        return ifIds;
    }
    
    /**
     * Funzione helper per formattare la data
     * @param {Date|String} date
     * @returns {String}
     */
    function formatDate(date) {
        if (!date) return '';
        
        if (typeof date === 'object' && date instanceof Date) {
            var day = ('0' + date.getDate()).slice(-2);
            var month = ('0' + (date.getMonth() + 1)).slice(-2);
            var year = date.getFullYear();
            return day + '/' + month + '/' + year;
        }
        
        return date.toString();
    }
    
    return {
        beforeSubmit: beforeSubmit,
        afterSubmit: afterSubmit
    };
});