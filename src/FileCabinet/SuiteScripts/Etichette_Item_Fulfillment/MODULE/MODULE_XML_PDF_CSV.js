/**
* CLASS_RL.js
* @NApiVersion 2.1
*/
define(["N/log", "N/search", "N/record", "N/render", "N/file"], function (log, search, record, render, file) {

  /*function creaCSV(testata, dati, separatore) {
    var testataCSV = testata.join(separatore) + "\r\n";
    var riga = [];
    var corpo = [];
    
      for (var ii = 0; ii < dati.length; ii++) {
        riga = [];
        for (var t = 0; t < testata.length; t++) {
          // Individuo l'elemento dell'array a partire da un elemento dell'oggeto di cui fa parte
          var elem = dati[ii].find(k => k['label'] === testata[t]);
          if (elem) {
            riga.push(elem.value);
          } else {
            riga.push("");
          }
        }
        riga = riga.join(separatore);
        corpo.push(riga);
        // FINE RIGA
      }
    

    var corpoCSV = corpo.join("\r\n");
    var csv = testataCSV + corpoCSV;
    return csv;
  }
*/
  /*

  ESEMPIO DI DATI DI INPUT:
  const testata = ["Nome", "Cognome", "Età"];
  const dati = [
    [
      { label: "Nome", value: "Mario" },
      { label: "Cognome", value: "Rossi" },
      { label: "Età", value: "30" }
    ],
    [
      { label: "Nome", value: "Anna" },
      { label: "Età", value: "25" }
    ]
  ];
  const separatore = ";"; // Puoi impostare il separatore desiderato, come ad esempio ";"

  */
  // Funzione che serve ad evitare gli errori dovutiad estrazioni di campi lista nella SS
  function checkListFields(ssResults, label, index) {
    return (ssResults[index].find(oI => oI['label'] === label).value[0] ? ssResults[index].find(oI => oI['label'] === label).value[0].text : '')
  }
  // Funzione che ripulisce tutte le stringhe da spazi e caratteri speciali, e inoltre sostituisce i caratteri accentati con i corrispondenti caratteri non accentati.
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
  function findFile(fileName, folder) {
    var fileSearchObj = search.create({
      type: "file",
      filters:
        [
          ["name", "is", fileName],
          "AND",
          ["folder", "is", folder],
        ],
      columns:
        [
          search.createColumn({
            name: "name",
            sort: search.Sort.ASC,
            label: "Name"
          }),
          search.createColumn({ name: "internalid", label: "Internal ID" })
        ]
    });
    var fileId;
    var searchResultCount = fileSearchObj.runPaged().count;
    log.debug("fileSearchObj result count", searchResultCount);
    if (searchResultCount >= 1) {
      fileSearchObj.run().each(function (result) {
        fileId = result.getValue({
          name: "internalid",
        });
        return false;
      });
    } else {
      return null;
    }
    return fileId;
  }

  // ------------------------------- Funzioni di autogenerazione delle cartelle:
  function findFolder(folderName, folderParentName) {
    var customFilters = [];
    customFilters.push(["name", "is", folderName]);
    customFilters.push("AND");
    customFilters.push([
      "parent",
      "anyof",
      folderParentName ? folderParentName : "@NONE@",
    ]);
    var folderSearchObj = search.create({
      type: "folder",
      filters: customFilters,
      columns: ["internalid"],
    });
    var searchResultCount = folderSearchObj.runPaged().count;
    var folderId;
    if (searchResultCount >= 1) {
      folderSearchObj.run().each(function (result) {
        folderId = result.getValue({
          name: "internalid",
        });
        return false;
      });
    } else {
      return null;
    }
    return folderId;
  }

  function createFolder(nameFolder, folderParentId) {
    var folderRecord = record.create({
      type: record.Type.FOLDER,
      isDynamic: true,
    });
    folderRecord.setValue({
      fieldId: "name",
      value: nameFolder,
    });
    if (folderParentId) {
      folderRecord.setValue({
        fieldId: "parent",
        value: folderParentId,
      });
    }
    var folderId = folderRecord.save({
      enableSourcing: true,
      ignoreMandatoryFields: true,
    });
    return folderId;
  }

  // Generazione di folder a partire dai Path: Serve per evitare di cambiare gli ID quando si passa da un ambiente all'altro.
  function generateFolderFromPath(path) {
    var folderHierarchy = path.split("/");
    var parentFolder = null;
    folderHierarchy.forEach(function (element) {
      if (element) {
        var folder = findFolder(element, parentFolder);
        if (!folder) {
          parentFolder = createFolder(element, parentFolder);
        } else {
          parentFolder = folder;
        }
      }
    });

    return parentFolder;
  }
  // --------------------------------- Fine funzioni autogenerazione cartelle --------------------------- //

  function createTableXML(classe, intestazione, valori) {
    var table = '<table class="' + classe + '"><thead><tr>';
    for (var i = 0; i < intestazione.length; i++) {
      table += "<th><strong>" + intestazione[i] + "</strong></th>";
    }
    table += "</tr></thead><tbody>";
    for (var i = 0; i < valori.length; i++) {
      table += "<tr>";
      for (var j = 0; j < valori[i].length; j++) {
        table += "<td>" + valori[i][j] + "</td>";
      }
      table += "</tr>";
    }
    table += "</tbody>" + "</table>";
    return table;
  }

  function generatePdfFileFromRawXml(xmlStr, fileName, folderPdf) {
    // var FOLDER esempio = 5398;
    var autoFolder = generateFolderFromPath(folderPdf); // definisco il nome della cartella nel file cabinet

    var pdfFile = render.xmlToPdf({
      xmlString: xmlStr,
    });

    pdfFile.folder = autoFolder; // Corrisponde alla cartella "Attachment to Receive"
    pdfFile.name = fileName;
    var fileId = pdfFile.save();
    log.debug("File ID...", fileId);
    return fileId;
  }

  function creaXML(arrElements) {
    var stringElements = arrElements.join(" ");
    /*
    for (var i = 0; i < arrElements.length; i++) {
        stringElements+= arrElements[i];
    }
    */
    // ESEMPI DI UTILIZZO DELLA FUNZIONE: 
    // CREO IL PDF:
    var templateCSS = file.load('../style.css').getContents();
    // Trasformo in stringa (altrimenti non funziona):
    templateCSS = templateCSS.toString();

    var xml =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<!DOCTYPE pdf PUBLIC "-//big.faceless.org//report" "report-1.1.dtd">\n' +
      '<pdf lang="ru-RU" xml:lang="ru-RU">\n' +
      "<head>\n" +
      '<link rel="stylesheet" type="text/css" href=""/>\n' +
      "<style>" +
      templateCSS +
      "</style>" +
      "</head>\n" +
      '<body font-size="18">\n' +
      stringElements +
      "</body>\n" +
      "</pdf>";
    return xml;
  }

  function popolaAdvancedTemplate(templateId, arrayElementsHead, arrayElementsLines, folderPdf, nomeFileOutput) {
    // log.debug("173", templateId);

    var advTemplate = file.load({
      id: templateId
    });
    log.debug("176", advTemplate.getContents());
    var renderer = render.create();
    log.debug("179", renderer);
    renderer.templateContent = advTemplate.getContents();
    log.debug("181", renderer);
    for (var i = 0; i < arrayElementsHead.length; i++) {
      // ESEMPIO DI AGGIUNTA CAMPO TESTATA:
      /*
      renderer.addCustomDataSource({
        format: render.DataSource.OBJECT,
        alias: "cedente",
        data: cedente
      });
      */
      renderer.addCustomDataSource({
        format: render.DataSource.OBJECT,
        alias: arrayElementsHead[i].alias,
        data: arrayElementsHead[i].obj
      });
      log.debug("196", renderer);
    }

    for (var j = 0; j < arrayElementsLines.length; j++) {
      /** 
      renderer.addCustomDataSource({
        format: render.DataSource.OBJECT,
        alias: "articoloRec",
        data: articoloRec
      }); 
      */
      log.debug("addCustomDataSource Data:", arrayElementsLines[j].obj);
      try {
        renderer.addCustomDataSource({
          format: render.DataSource.OBJECT,
          alias: arrayElementsLines[j].alias,
          data: arrayElementsLines[j].obj
        });
      } catch (e) {
        log.debug("Error renderer.addCustomDataSource: ", e);
      }
      // log.debug('line: ' + j, arrayElementsLines[j]);
      // log.debug('line: ' + j, renderer);
    }


    // log.debug("213", renderer);
    try {
      var contentXML = renderer.renderAsString();
    } catch (e) {
      log.debug("errore renderAsString", e);
    }
    log.debug("215", contentXML);
    var fileObj = file.create({
      name: nomeFileOutput, // devo parametrizzarlo!!!
      fileType: file.Type.XMLDOC,
      contents: contentXML
    });
    log.debug("218", fileObj);
    var autoFolder = generateFolderFromPath(folderPdf); // definisco il nome della cartella nel file cabinet

    fileObj.folder = autoFolder;
    var fileIdTemplateXml = fileObj.save();
    log.debug("Ho creato il file XML del Template Avanzato:", fileIdTemplateXml);
    return fileIdTemplateXml;

  } // Fine popola Advanced Template

  // Esempio campo testata:
  /*
  var pagamento ={
    mod_pagamento: xmlJsonParsed.mod_pagamento, 
    iban: xmlJsonParsed.iban,
    istituto: xmlJsonParsed.istituto,
    data_scadenza: xmlJsonParsed.data_scadenza,
    importo_pagamento: decimali(parseFloat(xmlJsonParsed.importo_pagamento, 2))
  } 
  */

  // Esempio assegnazione campi linea:
  /*
  var nItems = xmlJsonParsed.item__nssublist.length;
  var articoliArr = [];
  var art = {};
  for (var i = 0; i < nItems; i++) {
      art = {
        vendorcode: xmlJsonParsed.item__nssublist[i].vendorcode,
        description: xmlJsonParsed.item__nssublist[i].description,
        quantity__nsnumber: decimali(parseFloat(xmlJsonParsed.item__nssublist[i].quantity__nsnumber, 2)),
        rate__nsnumber: decimali(parseFloat(xmlJsonParsed.item__nssublist[i].rate__nsnumber, 2)),
        um: xmlJsonParsed.item__nssublist[i].um,
        taxrate: decimali(xmlJsonParsed.item__nssublist[i].taxrate),
        amount__nsnumber: decimali(parseFloat(xmlJsonParsed.item__nssublist[i].amount__nsnumber, 2))
      }       
      articoliArr.push(art);
  }
  var articoloRec = {articoli: articoliArr};
  */

  function creaPdfAdvancedTemplateDaRecord(recId, recType, templateId, folderPdf, nomeFileOutput) {
    var xmlTemplateFile = file.load(templateId);
    var renderer = render.create();
    renderer.templateContent = xmlTemplateFile.getContents();
    renderer.addRecord({
      templateName: 'record',
      record: record.load({
        type: recType,
        id: recId
      })
    });
    var poPdf = renderer.renderAsPdf();
    log.debug({
      title: "poPdf:",
      details: poPdf
    });

    // Salvo la versione pdf
    poPdf.folder = generateFolderFromPath(folderPdf);
    poPdf.name = nomeFileOutput;
    var pdfId = poPdf.save();
    log.debug({
      title: 'Ho creato il pdf:',
      details: pdfId
    });
  }

  // Creazione funzione di generazione etichette: 
  // Da utilizzare per tutti i clienti che vogliono un pulsante per la generazione di etichette custom. 
  // Richiede dei parametri da settare nel deployment dello script che definiscono i campi da scrivere nelle etichette e il campo che serve per fare il ciclo sulle etichette (solitamente la quantity)
  // ES: etichette per il cliente QUINCE
  function creaEtichette(SS_MODULE, idRec, templateName, searchItems, arrSSCustomLabels, customLabelLoop, folderPDF, forlderTemplate, pathLogo) {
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

      // Taglio i campi in base al Template corrispondente per assicurarmi che non sforino nelle righe.
      // I valori di taglio sono nella documentazione del cliente C&S sulla repository Lunghezza_campo_LAbel.txt
      // switch (templateName) {
      //     case 'LabelPrint_Etichetta_1':
      //         resItem = resItem.substring(0, 16);
      //         break;
      //     case 'LabelPrint_Etichetta_2':
      //         resItem = resItem.substring(0, 16);
      //         break;
      //     case 'LabelPrint_Etichetta_3':
      //         resItem = resItem.substring(0, 16);
      //         break;
      //     case 'LabelPrint_Etichetta_4':
      //         resItem = resItem.substring(0, 11);
      //         break;
      //     default:
      //         resItem = resItem.substring(0, 16);
      //         break;
      // }
      // Fine tagli di tutti campi


      // Ciclo sulle quantità degli oggetti in modo da ottenere esattamente una etichetta per Item
      for (var k = 0; k < resQuantity; k++) {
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

    // Estraggo il valore della cartella e del template corrispondente:
    var folderId = generateFolderFromPath(forlderTemplate);
    log.debug({
      title: "folderId:",
      details: folderId
    });
    log.debug({
      title: "templateName:",
      details: templateName
    });
    var templateId = findFile(templateName + '.html', folderId);
    log.debug({
      title: "templateId:",
      details: templateId
    });

    if (pathLogo) {
      // CREO L'ARRAY DELLE TABELLE DI TESTATA:
      var arrayElementsHead = [];
      // ciascun elemento è composto dall'alias e dall'oggetto vero e proprio
      arrayElementsHead.push({
        obj: {
          logo: pathLogo
        },
        alias: 'testata'
      });
    } else {
      var arrayElementsHead = [];
    }

    try {
      // Lancio la funzione che popola il template:
      var idFile = popolaAdvancedTemplate(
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
    return idFile;

  } // ------------------------------------- END FUNCTION ------------------------------------ //


  return {
    creaXML: creaXML,
    generatePdfFileFromRawXml: generatePdfFileFromRawXml,
    createTableXML: createTableXML,
    popolaAdvancedTemplate: popolaAdvancedTemplate,
    creaPdfAdvancedTemplateDaRecord: creaPdfAdvancedTemplateDaRecord,
    generateFolderFromPath: generateFolderFromPath,
    findFile: findFile,
    creaEtichette:creaEtichette
  };
});


/**
 * Come usare la funzione popolaAdvancedTemplate:
 * var idFile = module_xml_pdf.popolaAdvancedTemplate(14118,
                    arrayElementsHead,
                    arrayElementsLines,
                    '/SuiteScripts/OUTPUT_FILES'
                );
  PARAMETRI DI INPUT:
  1. id del template che prendiamo come riferimento;
  2. array dei campi di testata suddiviso in n tabelle in base a come vogliamo distribuirle e a come è fatto il template
  3. array dei campi di linea che segue la medesima logica del campo precedente
  4. indirizzo del file cabinet dove andremo ad inserire il file risultante

  STRUTTURA DEI PARAMETRI DI INPUT:
   - arrayElementsHead: 
      var arrayElementsHead = [];
      // ciascun elemento è composto dall'alias e dall'oggetto vero e proprio
      arrayElementsHead.push({
          obj: {
              customer: customer,
              nOrder: nOrder,
              subsidiary: subsidiary
          },
          alias: 'record' // tag che deve corrispondere a quello del template (es: ${record.customer} oppure poteva essere anche ${ciccio.customer}, se alias fosse stato 'ciccio')
      });
   - arrayElementsLines:
      var arrayElementsLines = [];
      arrayElementsLines.push({
          obj: recItems, // oggetto contenente tutte le coppie chiave/valore dei campi che dobbiamo inserire nella tabella
          alias: 'record' // in questo caso l'alias è il tag del record type non quello della sublist
      });


  PER RENDERE PARAMETRICO IL TEMPLATE INVECE DI USARLO COME ID, USA LA FUNZIONE findFile(fileName, folder) PRESENTE NELLA LIBRERIA:

  popolaAdvancedTemplate(findFile(fileName, folder), arrayElementsHead, arrayElementsLines, folderPdf, nomeFileOutput)
  in questo modo puoi parametrizzare il template senza bisogno di modificare la funzione
 * 
 */