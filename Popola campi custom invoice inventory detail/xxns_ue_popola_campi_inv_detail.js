/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 * @NModuleScope SameAccount
 */
define(['N/record'], function(record) {
    
    /**
     * Function che si esegue prima del salvataggio dell'invoice
     * @param {Object} context
     */
    function beforeSubmit(context) {
        try {
            var currentRecord = context.newRecord;
            var lineCount = currentRecord.getLineCount({ sublistId: 'item' });
            
            log.debug('Processing Invoice', 'Total lines: ' + lineCount);
            
            // Itera su tutte le linee dell'invoice
            for (var i = 0; i < lineCount; i++) {
                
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
                        
                        log.debug('Updated Line ' + i, {
                            serialLot: serialLotNumbers.join(', '),
                            expDates: expirationDates.join(', '),
                            quantities: quantities.join(', ')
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
                }
            }
            
        } catch (e) {
            log.error('Error in beforeSubmit', e.toString());
        }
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
        beforeSubmit: beforeSubmit
    };
});