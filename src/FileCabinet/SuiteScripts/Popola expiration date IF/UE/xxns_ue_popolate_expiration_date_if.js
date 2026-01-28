/**
 * @NApiVersion 2.x
 * @NScriptType UserEventScript
 */
define(['N/record', 'N/log', 'N/search'], function (record, log, search) {
    function beforeSubmit(context) {
        if (context.type === context.UserEventType.CREATE || context.type === context.UserEventType.EDIT) {
            var newRecord = context.newRecord;
            
            // Gestione logo basato sulla subsidiary
            var createdFrom = newRecord.getValue({ fieldId: 'createdfrom' });
            
            if (createdFrom) {
                try {
                    // Cerca il tipo e la subsidiary del record di origine
                    var lookupFields = search.lookupFields({
                        type: search.Type.TRANSACTION,
                        id: createdFrom,
                        columns: ['subsidiary', 'type']
                    });
                    
                    var subsidiary = lookupFields.subsidiary[0].value;
                    
                    log.debug('Record origine', 'ID: ' + createdFrom + ', Subsidiary: ' + subsidiary);
                    
                    // Imposta il logo in base alla subsidiary
                    if (subsidiary == 2) {
                        newRecord.setValue({
                            fieldId: 'custbody_xxns_subsidiaries_image',
                            value: 11602
                        });
                        log.debug('Logo impostato', 'Subsidiary 2 - Meditalia SAS');
                    } else {
                        newRecord.setValue({
                            fieldId: 'custbody_xxns_subsidiaries_image',
                            value: 11601
                        });
                        log.debug('Logo impostato', 'Subsidiary: ' + subsidiary + ' - Logo default');
                    }
                } catch (e) {
                    log.error('Errore recupero subsidiary', 'Errore: ' + e.message);
                }
            }
            
            // Gestione date di scadenza (codice originale)
            var lineCount = newRecord.getLineCount({ sublistId: 'item' });
            for (var i = 0; i < lineCount; i++) {
                var inventoryDetail = newRecord.getSublistSubrecord({
                    sublistId: 'item',
                    fieldId: 'inventorydetail',
                    line: i
                });
                
                if (inventoryDetail) {
                    var detailCount = inventoryDetail.getLineCount({ sublistId: 'inventoryassignment' });
                    var expirationDates = [];
                    
                    for (var j = 0; j < detailCount; j++) {
                        var expirationDate = inventoryDetail.getSublistValue({
                            sublistId: 'inventoryassignment',
                            fieldId: 'expirationdate',
                            line: j
                        });
                        
                        if (expirationDate) {
                            var formattedDate = formatItalianDate(expirationDate);
                            expirationDates.push(formattedDate);
                        }
                    }
                    
                    if (expirationDates.length > 0) {
                        var expirationDateString = expirationDates.join(', ');
                        newRecord.setSublistValue({
                            sublistId: 'item',
                            fieldId: 'custcol_xxns_expiration_date',
                            line: i,
                            value: expirationDateString
                        });
                    }
                } else {
                    log.debug("No inventory detail for line", i);
                }
            }
        }
    }
    
    function formatItalianDate(dateString) {
        var date = new Date(dateString);
        var day = ('0' + date.getDate()).slice(-2);
        var month = ('0' + (date.getMonth() + 1)).slice(-2);
        var year = date.getFullYear();
        return day + '/' + month + '/' + year;
    }
    
    return {
        beforeSubmit: beforeSubmit
    };
});