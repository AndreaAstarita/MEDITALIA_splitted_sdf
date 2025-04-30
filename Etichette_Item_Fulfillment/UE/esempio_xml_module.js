/**
 * @NApiVersion 2.0
 * @NScriptType UserEventScript
 */
define(['N/log', 'N/record', 'N/search', 'N/runtime', './../MODULE/SS_MODULE_V4', './../MODULE/MODULE_XML_PDF_CSV'],
    /**
     * @param {log} log
     * @param {record} record
     */
    function (log, record, search, runtime, SS_MODULE, module_xml_pdf) {
        /**
         * Defines the function definition that is executed before record is loaded.
         * @param {Object} scriptContext
         * @param {Record} scriptContext.newRecord - New record
         * @param {string} scriptContext.type - Trigger type; use values from the context.UserEventType enum
         * @param {Form} scriptContext.form - Current form
         * @param {ServletRequest} scriptContext.request - HTTP request information sent from the browser for a client action only.
         * @since 2015.2
         */
        function beforeLoad(scriptContext) {
            var cRecord = scriptContext.newRecord;
            var idRec = scriptContext.newRecord.id;

            var scriptObj = runtime.getCurrentScript();
            var searchItems = scriptObj.getParameter({ name: 'custscript_ss_items_cc' });
            log.debug('searchItems:', searchItems);

            // ------------------- TIPOLOGIA DI TEMPLATE ------------------------- //
            var tipoEtichetta = scriptContext.newRecord.getValue({
                fieldId: 'custbody6'
            });
            log.debug('tipoEtichetta:', tipoEtichetta);

            switch (tipoEtichetta) {
                case 'LABEL 1':
                    var templateName = 'LabelPrint_Etichetta_1';
                    break;
                case 'LABEL 2':
                    var templateName = 'LabelPrint_Etichetta_2';
                    break;
                case 'LABEL 3':
                    var templateName = 'LabelPrint_Etichetta_3';
                    break;
                case 'LABEL 4':
                    var templateName = 'LabelPrint_Etichetta_4';
                    break;
                default:
                    var templateName = 'LabelPrint_Etichetta_Default';
                    break;
            }
            // ------------------------------------------------------------------ //

            // pulsante deve essere visualizzato solo in VIEW e non in EDIT
            if (scriptContext.type === scriptContext.UserEventType.VIEW) {
                var filtri = [];
                var fRecord = search.createFilter({
                    name: 'internalid',
                    operator: search.Operator.ANYOF,
                    values: idRec
                });
                filtri.push(fRecord);

                var resItems = SS_MODULE.ssResults(searchItems, filtri);
                log.debug('resItems:', resItems);

                try {
                    var arrLines = [];
                    var objLine = {};
                    for (var i = 0; i < resItems.length; i++) {
                        log.debug({
                            title: "resItems[i].find(oI => oI['label'] === 'Item'):",
                            details: resItems[i].find(oI => oI['label'] === 'Item')
                        });
                        var resItem = resItems[i].find(oI => oI['label'] === 'Item').value[0].text;
                        var resListinoPers = resItems[i].find(oI => oI['label'] === 'Listino Personalizzato').value;
                        var resUpcCode = resItems[i].find(oI => oI['label'] === 'UPC Code').value;
                        // Compongo la variabile linea
                        objLine = {
                            item: resItem,
                            listinoPers: resListinoPers,
                            upcCode: resUpcCode
                        }
                        arrLines.push(objLine);
                    }
                } catch (e) {
                    log.debug({
                        title:'Errore Creazione oggetti query:', 
                        details: e
                    });
                }




                var customer = cRecord.getValue({
                    fieldId: 'entity'
                });
                var nOrder = cRecord.getValue({
                    fieldId: 'tranid'
                });
                var subsidiary = cRecord.getValue({
                    fieldId: 'subsidiary'
                });

                var nlines = cRecord.getLineCount({
                    sublistId: 'item'
                });

                // var arrLines = [];
                // var objLine = {};
                // for (var i = 0; i < nlines; i++) {
                //     objLine = {
                //         item: cRecord.getSublistValue({
                //             sublistId: 'item',
                //             fieldId: 'item',
                //             line: i
                //         }),
                //         amount: cRecord.getSublistValue({
                //             sublistId: 'item',
                //             fieldId: 'itemfxamount',
                //             line: i
                //         }),
                //         description: cRecord.getSublistValue({
                //             sublistId: 'item',
                //             fieldId: 'description',
                //             line: i
                //         })
                //     }
                //     arrLines.push(objLine);
                // }
                // var recItems = { items: arrLines };

                // CREO L'ARRAY DELLE TABELLE DI TESTATA:
                var arrayElementsHead = [];
                // ciascun elemento è composto dall'alias e dall'oggetto vero e proprio
                arrayElementsHead.push({
                    obj: {
                        customer: customer,
                        nOrder: nOrder,
                        subsidiary: subsidiary
                    },
                    alias: 'testata'
                });

                log.debug({
                    title: "arrayElementsHead:",
                    details: arrayElementsHead
                });


                // CREO L'ARRAY DELLE TABELLE DI LINEA:
                var arrayElementsLines = [];

                arrayElementsLines.push({
                    obj: recItems,
                    alias: 'record' // in questo caso l'alias è il tag del record type non quello della sublist
                });

                log.debug({
                    title: "arrayElementsLines:",
                    details: arrayElementsLines
                });

                log.debug({
                    title: "arrLines:",
                    details: arrLines
                });

                // Estraggo il valore della cartella e del template corrispondente:
                var folderId = module_xml_pdf.generateFolderFromPath('/SuiteScripts/CeS/Etichette_Custom_IF/templates');
                log.debug({
                    title: "folderId:",
                    details: folderId
                });
                log.debug({
                    title: "templateName:",
                    details: templateName
                });
                // RICORDO CHE IL FILE DEVE ESSERE IN FORMATO HTML, NON XML
                var templateId = module_xml_pdf.findFile(templateName + '.html', folderId);
                log.debug({
                    title: "templateId:",
                    details: templateId
                });
                try {
                    // Lancio la funzione che popola il template:
                    var idFile = module_xml_pdf.popolaAdvancedTemplate(templateId,
                        [],
                        arrayElementsLines,
                        '/SuiteScripts/CeS/Etichette_Custom_IF/OUTPUT_FILES',
                        'IF_ItemsLabels_' + idRec
                    );
                    log.debug("File ID...", idFile);
                } catch (e) {
                    log.error({
                        title: e.title,
                        details: e.message
                    });
                }
            } // END IF VIEW MODE
        }

        /**
         * Defines the function definition that is executed before record is submitted.
         * @param {Object} scriptContext
         * @param {Record} scriptContext.newRecord - New record
         * @param {Record} scriptContext.oldRecord - Old record
         * @param {string} scriptContext.type - Trigger type; use values from the context.UserEventType enum
         * @since 2015.2
         */
        function beforeSubmit(scriptContext) {

        }

        /**
         * Defines the function definition that is executed after record is submitted.
         * @param {Object} scriptContext
         * @param {Record} scriptContext.newRecord - New record
         * @param {Record} scriptContext.oldRecord - Old record
         * @param {string} scriptContext.type - Trigger type; use values from the context.UserEventType enum
         * @since 2015.2
         */
        function afterSubmit(scriptContext) {

        }

        return {
            beforeLoad: beforeLoad,
            beforeSubmit: beforeSubmit,
            afterSubmit: afterSubmit
        };
    });
