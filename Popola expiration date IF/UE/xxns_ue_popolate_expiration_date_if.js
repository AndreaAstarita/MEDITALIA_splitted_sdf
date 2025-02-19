/**
 * @NApiVersion 2.x
 * @NScriptType UserEventScript
 */
define(['N/record', 'N/log'], function (record, log) {
    function beforeSubmit(context) {
        if (context.type === context.UserEventType.CREATE || context.type === context.UserEventType.EDIT) {
            var newRecord = context.newRecord;
            var lineCount = newRecord.getLineCount({ sublistId: 'item' });

            for (var i = 0; i < lineCount; i++) {
                // Ottieni il subrecord 'inventorydetail' per la riga corrente
                var inventoryDetail = newRecord.getSublistSubrecord({
                    sublistId: 'item',
                    fieldId: 'inventorydetail',
                    line: i
                });

                // Controlla se il subrecord esiste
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
                            // Converti la data nel formato italiano
                            var formattedDate = formatItalianDate(expirationDate);
                            expirationDates.push(formattedDate);
                        }
                    }

                    // Imposta il valore nel campo della riga se ci sono date di scadenza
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
        var month = ('0' + (date.getMonth() + 1)).slice(-2); // I mesi partono da 0
        var year = date.getFullYear();
        return day + '/' + month + '/' + year;
    }

    return {
        beforeSubmit: beforeSubmit
    };
});
