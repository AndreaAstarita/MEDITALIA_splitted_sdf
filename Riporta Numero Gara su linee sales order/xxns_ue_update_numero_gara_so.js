/**
 * Script per la validazione e aggiornamento delle linee del Sales Order
 * con il database gare personalizzato - SOLO IN CREAZIONE
 * 
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */

define(['N/record', 'N/search', 'N/log'], function (record, search, log) {

    function afterSubmit(context) {
        if (context.type !== context.UserEventType.CREATE) {
            return;
        }

        try {
            var salesOrderId = context.newRecord.id;

            var salesOrder = record.load({
                type: record.Type.SALES_ORDER,
                id: salesOrderId,
                isDynamic: false
            });

            var entityId = salesOrder.getValue('entity');
            var tranDate = salesOrder.getValue('trandate');

            if (!entityId) {
                log.error('Errore', 'Entity non trovato nel Sales Order ID: ' + salesOrderId);
                return;
            }

            log.audit('Inizio elaborazione', 'Sales Order ID: ' + salesOrderId + ', Entity: ' + entityId);

            var lineCount = salesOrder.getLineCount('item');
            var messaggiAvviso = [];
            var aggiornamenti = false;

            for (var i = 0; i < lineCount; i++) {
                var itemId = salesOrder.getSublistValue('item', 'item', i);
                var rate = salesOrder.getSublistValue('item', 'rate', i);
                var currentGareValue = salesOrder.getSublistValue('item', 'custcol_xxns_namegarsuso', i);

                if (itemId && rate && !currentGareValue) {
                    var risultato = cercaCorrispondenzaGare(entityId, itemId, rate, tranDate);

                    if (risultato.recordTrovati.length === 1) {
                        salesOrder.setSublistValue('item', 'custcol_xxns_namegarsuso', i, risultato.recordTrovati[0].id);
                        aggiornamenti = true;
                        log.audit('Aggiornamento', 'Linea ' + (i + 1) + ': Impostato custcol_xxns_namegarsuso = ' + risultato.recordTrovati[0].id);

                    } else if (risultato.recordTrovati.length > 1) {
                        var recordPiuVicino = trovaRecordConDataPiuVicina(risultato.recordTrovati, tranDate);
                        if (recordPiuVicino) {
                            salesOrder.setSublistValue('item', 'custcol_xxns_namegarsuso', i, recordPiuVicino.id);
                            aggiornamenti = true;

                            var itemName = getItemName(itemId);
                            messaggiAvviso.push('Linea ' + (i + 1) + ' - Articolo "' + itemName + '": trovate ' +
                                risultato.recordTrovati.length + ' corrispondenze. Selezionata quella più vicina per data.');

                            log.audit('Multipli record', 'Linea ' + (i + 1) + ': Selezionato ID: ' + recordPiuVicino.id);
                        }
                    }
                }
            }

            if (aggiornamenti) {
                if (messaggiAvviso.length > 0) {
                    var currentMemo = salesOrder.getValue('memo') || '';
                    var newMemo = currentMemo + (currentMemo ? '\n\n' : '') + 'AVVISI GARE:\n' + messaggiAvviso.join('\n');
                    salesOrder.setValue('custbody_xxns_alert_gare_multiple', newMemo);
                }

                var savedId = salesOrder.save({
                    enableSourcing: false,
                    ignoreMandatoryFields: true
                });

                log.audit('Sales Order aggiornato', 'ID: ' + savedId + ' con aggiornamenti effettuati.');
            } else {
                log.audit('Nessun aggiornamento necessario', 'Sales Order ID: ' + salesOrderId);
            }

        } catch (e) {
            log.error('Errore generale', 'Sales Order ID: ' + (context.newRecord.id || 'N/A') + ' - Errore: ' + e.message + ' - Stack: ' + e.stack);
        }
    }

    function cercaCorrispondenzaGare(entityId, itemId, rate) {
        try {
            var searchObj = search.create({
                type: 'customrecord_xxns_databasegare',
                filters: [
                    ['custrecord_xxns_dbgente', 'anyof', entityId],
                    'AND',
                    ['custrecord_xxns_dbgreferenze', 'anyof', itemId],
                    'AND',
                    ['custrecord_xxns_prezzounitaoffamount', 'equalto', rate],
                    'AND',
                    ["custrecord_xxns_finegara","is","F"]
                ],
                columns: [
                    'internalid',
                    'created',
                    'custrecord_xxns_dbgente',
                    'custrecord_xxns_dbgreferenze',
                    'custrecord_xxns_prezzounitaoffamount'
                ]
            });

            var recordTrovati = [];
            var searchResult = searchObj.run();

            searchResult.each(function (result) {
                recordTrovati.push({
                    id: result.getValue('internalid'),
                    created: result.getValue('created'),
                    entity: result.getValue('custrecord_xxns_dbgente'),
                    item: result.getValue('custrecord_xxns_dbgreferenze'),
                    rate: result.getValue('custrecord_xxns_prezzounitaoffamount')
                });
                return true;
            });

            return {
                recordTrovati: recordTrovati,
                entityId: entityId,
                itemId: itemId,
                rate: rate
            };

        } catch (e) {
            log.error('Errore nella ricerca', 'Entity: ' + entityId + ', Item: ' + itemId + ' - Errore: ' + e.message);
            return { recordTrovati: [] };
        }
    }

    function trovaRecordConDataPiuVicina(records, tranDate) {
        if (!records || records.length === 0) return null;

        var targetDate = new Date(tranDate);
        var recordPiuVicino = null;
        var differenzaMinima = null;

        records.forEach(function (rec) {
            var createdDate = parseDate(rec.created);
            if (!createdDate) {
                log.debug("Data non valida", "Valore: " + rec.created);
                return;
            }

            var diff = Math.abs(targetDate.getTime() - createdDate.getTime());
            if (differenzaMinima === null || diff < differenzaMinima) {
                differenzaMinima = diff;
                recordPiuVicino = rec;
            }
        });

        return recordPiuVicino;
    }

    function parseDate(input) {
        try {
            var parts = input.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{1,2}):(\d{2})\s?(AM|PM)?$/i);
            if (!parts) return null;

            var day = parseInt(parts[1], 10);
            var month = parseInt(parts[2], 10) - 1;
            var year = parseInt(parts[3], 10);
            var hour = parseInt(parts[4], 10);
            var minute = parseInt(parts[5], 10);
            var period = parts[6];

            if (period) {
                if (period.toUpperCase() === 'PM' && hour < 12) hour += 12;
                if (period.toUpperCase() === 'AM' && hour === 12) hour = 0;
            }

            return new Date(year, month, day, hour, minute);
        } catch (e) {
            return null;
        }
    }

    function getItemName(itemId) {
        try {
            var lookupResult = search.lookupFields({
                type: search.Type.ITEM,
                id: itemId,
                columns: ['itemid', 'displayname']
            });

            return lookupResult.itemid || lookupResult.displayname || 'Item ID: ' + itemId;

        } catch (e) {
            log.debug('Nome item non trovato', 'Item ID: ' + itemId + ' - Errore: ' + e.message);
            return 'Item ID: ' + itemId;
        }
    }

    return {
        afterSubmit: afterSubmit
    };
});
