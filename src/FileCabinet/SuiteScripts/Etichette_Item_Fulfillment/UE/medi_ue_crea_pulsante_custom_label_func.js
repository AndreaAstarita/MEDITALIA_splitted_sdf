/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */
define(['N/file', 'N/log', 'N/url', 'N/record', 'N/runtime', 'N/search', './../MODULE/MODULE_XML_PDF_CSV', './../MODULE/SS_MODULE_V4'],
    /**
     * @param {log} log
     */
    (file, log, url, record, runtime, search, module_xml_pdf, SS_MODULE) => {
        /**
         * Defines the function definition that is executed before record is loaded.
         * @param {Object} scriptContext
         * @param {Record} scriptContext.newRecord - New record
         * @param {string} scriptContext.type - Trigger type; use values from the context.UserEventType enum
         * @param {Form} scriptContext.form - Current form
         * @param {ServletRequest} scriptContext.request - HTTP request information sent from the browser for a client action only.
         * @since 2015.2
         */

        function checkFields(ssResults, label, index) {
            if (ssResults[index].find(oI => oI['label'] === label).value == '') {
                log.debug('sono in un campo vuoto:', label);
                return '';
            } else if (ssResults[index].find(oI => oI['label'] === label).value[0].text) {
                log.debug('sono in un campo lista:', label);
                return ssResults[index].find(oI => oI['label'] === label).value[0].text;
            } else {
                log.debug('sono in un campo non lista:', label);
                return ssResults[index].find(oI => oI['label'] === label).value;
            }
        }

        // Funzione che serve ad evitare gli errori dovutiad estrazioni di campi lista nella SS
        function checkListFields(ssResults, label, index) {
            return (ssResults[index].find(oI => oI['label'] === label).value[0] ? ssResults[index].find(oI => oI['label'] === label).value[0].text : '')
        }
        function cleanStringForXmlRenderer(inputString) {
            // Verifica che l'input sia una stringa
            if (typeof inputString !== 'string') {
                return inputString;
            }

            // Mappa di sostituzione per caratteri accentati
            const accentMap = {
                'à': 'a', 'á': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a', 'å': 'a',
                'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e',
                'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i',
                'ò': 'o', 'ó': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o',
                'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u',
                'ý': 'y', 'ÿ': 'y',
                'ñ': 'n',
                'ç': 'c',
                'À': 'A', 'Á': 'A', 'Â': 'A', 'Ã': 'A', 'Ä': 'A', 'Å': 'A',
                'È': 'E', 'É': 'E', 'Ê': 'E', 'Ë': 'E',
                'Ì': 'I', 'Í': 'I', 'Î': 'I', 'Ï': 'I',
                'Ò': 'O', 'Ó': 'O', 'Ô': 'O', 'Õ': 'O', 'Ö': 'O',
                'Ù': 'U', 'Ú': 'U', 'Û': 'U', 'Ü': 'U',
                'Ý': 'Y',
                'Ñ': 'N',
                'Ç': 'C'
            };

            return inputString
                // Rimuovi caratteri accentati
                .replace(/[àáâãäåèéêëìíîïòóôõöùúûüýÿñçÀÁÂÃÄÅÈÉÊËÌÍÎÏÒÓÔÕÖÙÚÛÜÝÑÇ]/g,
                    char => accentMap[char] || char)
                // Rimuove spazi all'inizio e alla fine
                .trim()
                // Rimuove tutti gli spazi interni
                .replace(/\s+/g, '')
                // Rimuove caratteri speciali e punteggiatura
                .replace(/[^\w]/gi, '')
                // Rimuove caratteri non stampabili
                .replace(/[\0-\x1F\x7F-\x9F]/g, '')
                // Converte in camelCase
                .replace(/(?:^\w|[A-Z]|\b\w)/g, function (word, index) {
                    return index === 0 ? word.toLowerCase() : word.toUpperCase();
                })
                // Rimuove eventuali caratteri non ASCII
                .replace(/[^\x00-\x7F]/g, '');
        }
        
        // COMINCIA LO USER EVENT
        const beforeLoad = (scriptContext) => {
            log.debug({
                title: 'Info User:',
                details: runtime.getCurrentUser()
            })
            var idRec = scriptContext.newRecord.id;
            // var recQuote = scriptContext.newRecord.type;
            var scriptObj = runtime.getCurrentScript();
            var searchItems = scriptObj.getParameter({ name: 'custscript_ss_if' });
            // ATTENZIONE!!! GLI ARRAY PASSATI COME PARAMETRI DEVONO AVERE I DOPPI APICI!!! Se ci metto gli apici singoli da errore
            var arrSSCustomLabels = JSON.parse(scriptObj.getParameter({ name: 'custscript_array_labels_ss' }));
            var customLabelLoop = scriptObj.getParameter({ name: 'custscript_label_loop' });
            var folderTemplate = scriptObj.getParameter({ name: 'custscript_template_folder' });
            var folderPDF = scriptObj.getParameter({ name: 'custscript_folder_pdf' });
            var templateName = scriptObj.getParameter({ name: 'custscript_template_name' });
            var indirizzoLogo = scriptObj.getParameter({ name: 'custscript_path_logo' });
            var flagChecked = scriptObj.getParameter({ name: 'custscript_flag_checked' });
            var flagUnChecked = scriptObj.getParameter({ name: 'custscript_flag_unchecked' });

            if (scriptContext.type === scriptContext.UserEventType.VIEW) {

                // Creazione funzione di generazione etichette:
                function creaEtichette(SS_MODULE, idRec, templateName, searchItems, arrSSCustomLabels, customLabelLoop, folderPDF, folderTemplate, pathLogo, flagChecked, flagUnChecked) {
                    var filtri = [];
                    var fRecord = search.createFilter({
                        name: 'internalid',
                        operator: search.Operator.ANYOF,
                        values: idRec
                    });
                    filtri.push(fRecord);

                    var resItems = SS_MODULE.ssResults(searchItems, filtri);
                    log.debug('resItems:', resItems);
                    var arrLines = [];
                    // Remove this line as we'll declare objLine inside the loop
                    // var objLine = {};

                    // Salvo il risultato della Search:
                    // saveJsonToFile(resItems, 2382, 'ss_if.json');
                    log.debug({
                        title: 'templateName pre campi',
                        details: templateName
                    })
                    log.debug({
                        title: 'arrSSCustomLabels pre campi',
                        details: arrSSCustomLabels
                    })
                    // CICLO SUI RISULTATI DELLA ss:
                    for (var i = 0; i < resItems.length; i++) {
                        // Estraggo i Valori delle quantità per ciascun tipo di Item e creo una singola linea per ciascun Item
                        var resQuantity = resItems[i].find(oI => oI['label'] === customLabelLoop).value;

                        // Esempi di assegnazioni singoli, senza automatismi
                        // var resItemRate = resItems[i].find(oI => oI['label'] === 'Item Rate').value;
                        // var resTipoItem = checkListFields(resItems, 'Tipo Item', i);


                        // Taglio i campi in base al Template corrispondente per assicurarmi che non sforino nelle righe.
                        // I valori di taglio sono nella documentazione del cliente C&S sulla repository Lunghezza_campo_LAbel.txt
                        // switch (templateName) {
                        //     case 'LabelPrint_Etichetta_1':
                        //         resItem = resItem.substring(0, 16);
                        //         resListinoPers = resListinoPers.substring(0, 10);
                        //         log.debug({
                        //             title: 'resItem<br>resListinoPers',
                        //             details: resItem + '<br>' + resListinoPers
                        //         });
                        //         break;
                        //     case 'LabelPrint_Etichetta_2':
                        //         resItem = resItem.substring(0, 16);
                        //         resListinoPers = resListinoPers.substring(0, 10);
                        //         resMetallo = resMetallo.substring(0, 5);
                        //         resDescription = resDescription.substring(0, 26);
                        //         resTitolo = resTitolo.substring(0, 3);
                        //         resClass = resClass.substring(0, 12);
                        //         resPesoLordo = resPesoLordo.substring(0, 4);
                        //         resCustomerPartNum = resCustomerPartNum.substring(0, 15);
                        //         resKinNetherlands1 = resKinNetherlands1.substring(0, 3);
                        //         resKinNetherlands2 = resKinNetherlands2.substring(0, 3);
                        //         break;
                        //     case 'LabelPrint_Etichetta_3':
                        //         resItem = resItem.substring(0, 16);
                        //         resItemRate = resItemRate.substring(0, 10);
                        //         resDescription = resDescription.substring(0, 30);
                        //         resCustomerPartNum = resCustomerPartNum.substring(0, 15);
                        //         resPoChristGermany = resPoChristGermany.substring(0, 15); // (15 valore di esempio) mi serve il valore per il quale tagliare
                        //         resMaterial = resMaterial.substring(0, 15); // (valore di esempio) devo avere il valore corretto
                        //         // La valuta ha sempre lunghezza 1 perchè la scrivo io nelle condizioni
                        //         break;
                        //     case 'LabelPrint_Etichetta_4':
                        //         resItem = resItem.substring(0, 11);
                        //         resMaterial = resMaterial.substring(0, 15);
                        //         resDescription = resDescription.substring(0, 30);
                        //         break;
                        //     default:
                        //         resItem = resItem.substring(0, 16);
                        //         resMetallo = resMetallo.substring(0, 5);
                        //         resTitolo = resTitolo.substring(0, 3);
                        //         // La valuta ha sempre lunghezza 1 perchè la scrivo io nelle condizioni
                        //         resUnit = resUnit.substring(0, 2);
                        //         resBasePrice = resBasePrice.substring(0, 7);
                        //         break;
                        // }
                        // Fine tagli di tutti campi


                        // Ciclo sulle quantità degli oggetti in modo da ottenere esattamente una etichetta per Item
                        for (var k = 0; k < resQuantity; k++) {
                            // // Compongo la variabile linea
                            // objLine = {
                            //     item: resItem,
                            //     listinoPers: resListinoPers,
                            //     upcCode: resUpcCode,
                            //     metallo: resMetallo,
                            //     description: resDescription,
                            //     customerCod: resCustomerCod,
                            //     class: resClass,
                            //     customerPartNum: resCustomerPartNum,
                            //     pesoLordo: resPesoLordo,
                            //     kinNetherlands1: resKinNetherlands1,
                            //     kinNetherlands2: resKinNetherlands2,
                            //     titolo: resTitolo,
                            //     poChristGermany: resPoChristGermany,
                            //     itemRate: resItemRate,
                            //     material: resMaterial,
                            //     basePrice: resBasePrice,
                            //     valuta: ((resCurrency == 'Euro') ? '€' : ((resCurrency == 'US Dollar') ? '$' : '')),
                            //     // memberOf: resMemberOf,
                            //     tipoItem: resTipoItem,
                            //     unit: resUnit
                            // }

                            // FONDAMENTALE!!!!! Create a new object for each iteration
                            // SENZA QUESTO PEZZO AVREMO SEMPRE LO STESSO DATO
                            var objLine = {};  // Move the declaration here
                            var resCustomLabel = '';
                            objLine['n'] = k + 1;
                            objLine[cleanStringForXmlRenderer(customLabelLoop)] = resQuantity;

                            // Estraggo tutti i campi che mi servono in base ai parametri passati dal deployment, che dovranno andare a comporre la mia etichetta custom
                            for (var j = 0; j < arrSSCustomLabels.length; j++) {
                                log.debug({
                                    title: 'arrSSCustomLabels[j]',
                                    details: arrSSCustomLabels[j]
                                });
                                resCustomLabel = '';
                                // resCustomLabel = resItems[i].find(oI => oI['label'] === arrSSCustomLabels[j]).value;
                                resCustomLabel = checkFields(resItems, arrSSCustomLabels[j], i);
                                // Ripulisco le etichette di tutti gli eventuali spazi o caratteri speciali che possono dare errore:
                                objLine[cleanStringForXmlRenderer(arrSSCustomLabels[j])] = resCustomLabel;
                            }
                           
                            log.debug({
                                title: cleanStringForXmlRenderer(customLabelLoop),
                                details: objLine[cleanStringForXmlRenderer(customLabelLoop)]
                            });
                            log.debug({
                                title: 'objLine[' + k + ']:',
                                details: objLine['n']
                            });

                            // Aggiorno il record delle linee: Array composto dinamicamente
                            arrLines.push(objLine);
                        }
                        // ALLA FINE DI OGNI QUANTITà DI ITEM DEVO AGGIUNGERE L'ETICHETTA RIEPILOGATIVA: 
                        // DOPO AVER AGGIUNGO L'ETICHETTA DEVO FARE IL PUSH NELL'ARRAY arrLines 
                        // Setto quindi un totale per ciascun item
                    } // end loop REsults

                    // ------------------------- COSTRUZIONE DATI INPUT PER IL TEMPLATE ------------------------ //
                    var recItems = { items: arrLines };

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
                        title: "arrayElementsLines[j].alias:<br>arrayElementsLines[j].obj",
                        details: arrayElementsLines[0].alias + '<br>' + arrayElementsLines[0].obj
                    });


                    // Estraggo il valore della cartella e del template corrispondente:
                    var folderId = module_xml_pdf.generateFolderFromPath(folderTemplate);
                    log.debug({
                        title: "folderId:",
                        details: folderId
                    });
                    log.debug({
                        title: "templateName:",
                        details: templateName
                    });
                    var templateId = module_xml_pdf.findFile(templateName + '.html', folderId);
                    log.debug({
                        title: "templateId:",
                        details: templateId
                    });

                    if (pathLogo) {
                        log.debug('pathLogo:', pathLogo);
                        // CREO L'ARRAY DELLE TABELLE DI TESTATA:
                        var arrayElementsHead = [];
                        // ciascun elemento è composto dall'alias e dall'oggetto vero e proprio
                        arrayElementsHead.push({
                            obj: {
                                logo: pathLogo,
                                checked: flagChecked,
                                unchecked: flagUnChecked
                            },
                            alias: 'testata'
                        });
                    } else {
                        var arrayElementsHead = [];
                    }

                    try {
                        // Lancio la funzione che popola il template:
                        var idFile = module_xml_pdf.popolaAdvancedTemplate(
                            templateId,
                            arrayElementsHead,
                            arrayElementsLines,
                            folderPDF,
                            templateName + '_' + idRec
                        );
                        log.debug("File ID...", idFile);
                    } catch (e) {
                        log.error({
                            title: 'Errore nella creazione del file: ' + e.title,
                            details: e.message
                        });
                    }

                    // ----------------------------------------------------------------------------------------- //
                    return idFile;

                } // ------------------------------------- END FUNCTION ------------------------------------ //


                // Richiamo la funzione
                var idPdf = creaEtichette(SS_MODULE, idRec, templateName, searchItems, arrSSCustomLabels, customLabelLoop, folderPDF, folderTemplate, indirizzoLogo, flagChecked, flagUnChecked);
                log.debug('idPdf:', idPdf);

                // ------------------- TIPOLOGIA DI TEMPLATE ------------------------- //
                // var tipoEtichetta = scriptContext.newRecord.getValue({
                //     fieldId: 'custbodyxxns_fu'
                // });
                // log.debug('tipoEtichetta:', tipoEtichetta);

                // switch (tipoEtichetta) {
                //     case 'LABEL 1':
                //         var templateName = 'LabelPrint_Etichetta_1';
                //         break;
                //     case 'LABEL 2':
                //         var templateName = 'LabelPrint_Etichetta_2';
                //         break;
                //     case 'LABEL 3':
                //         var templateName = 'LabelPrint_Etichetta_3';
                //         break;
                //     case 'LABEL 4':
                //         var templateName = 'LabelPrint_Etichetta_4';
                //         break;
                //     default:
                //         var templateName = 'LabelPrint_Etichetta_Default';
                //         break;
                // }
                // ------------------------------------------------------------------ //

                // Parte finale della creazione del pulante e dell'assegnazione della relativa funzione.
                const stSuiteletLinkParam = runtime.getCurrentScript().getParameter({
                    name: 'custscript_id_suitlet_button' // Questo ID � quello del parametro, NON QUELLO DELLO SCRIPT!!!
                });
                scriptContext.form.addButton({
                    id: 'custpage_print_pdf_btn',
                    label: 'Print Labels',
                    //functionName:  buttonCallSuitelet
                    functionName: "window.open(\"" + stSuiteletLinkParam + "&fileId=" + idPdf + "\",\"suitletpopup\",\"width=800,height=600\")"
                });
            } // Fine condizione VIEW MODE
        }
        /**
         * Defines the function definition that is executed before record is submitted.
         * @param {Object} scriptContext
         * @param {Record} scriptContext.newRecord - New record
         * @param {Record} scriptContext.oldRecord - Old record
         * @param {string} scriptContext.type - Trigger type; use values from the context.UserEventType enum
         * @since 2015.2
         */
        const beforeSubmit = (scriptContext) => {

        };

        /**
         * Defines the function definition that is executed after record is submitted.
         * @param {Object} scriptContext
         * @param {Record} scriptContext.newRecord - New record
         * @param {Record} scriptContext.oldRecord - Old record
         * @param {string} scriptContext.type - Trigger type; use values from the context.UserEventType enum
         * @since 2015.2
         */
        const afterSubmit = (scriptContext) => {

        };

        return {
            beforeLoad,
            beforeSubmit,
            afterSubmit
        };
    });
