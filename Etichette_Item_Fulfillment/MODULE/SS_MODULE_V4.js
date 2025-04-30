define(["N/search"], function (search) {
  function processJsonObject(jsonObject) {
    var keys = Object.keys(jsonObject);
    var resultArray = [];

    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var value = jsonObject[key];

      resultArray.push({
        key: key,
        value: value
      });
    }

    return resultArray;
  }
  function noDuplicati(oldValueElement, label, name){
    return (!oldValueElement ? label : "Etichetta Duplicata campo: "+ name)
  }
  // FUNZIONE CHE RESTITUISCE LA FORMA CONTRATTA DELL'OUTPUT
  function compressOutput(outputComplete) {
    var outputCompressed = [];
    for (j = 0; j < outputComplete.length; j++) {
      var elSS = {};
      
      for (i = 0; i < outputComplete[j].length; i++) {
        var labelCompress = noDuplicati(elSS[outputComplete[j][i].label], outputComplete[j][i].label, outputComplete[j][i].name)
        if (Array.isArray(outputComplete[j][i].value) && outputComplete[j][i].value[0]) {
          // log.debug("campo di tipo lista:", outputComplete[j][i].value);
          elSS[labelCompress] = outputComplete[j][i].value[0].text;
        } else if(Array.isArray(outputComplete[j][i].value) && outputComplete[j][i].value.length===0){
          elSS[labelCompress] = "";
        }
        else {
          elSS[labelCompress] = outputComplete[j][i].value;
        }

      }
      outputCompressed.push(elSS);
    }
    return outputCompressed;
  }

  //FUNZIONE PRINCIPALE
  function ssResults(SavedSearch, dynamicFilters) {
    var itemSearchObj = search.load({
      id: SavedSearch,
    });
    log.debug("FIltri SS Originali", itemSearchObj.filters);
    if (dynamicFilters[0]) {
      itemSearchObj.filters = itemSearchObj.filters.concat(dynamicFilters);
    }
    log.debug("FIltri SS Completi", itemSearchObj.filters);
    var arrItems = [];

    var searchResultCount = itemSearchObj.runPaged().count;
    log.debug("itemSearchObj result count", searchResultCount);

    var resultSet = itemSearchObj.run();

    // now take the first portion of data.
    var currentRange = resultSet.getRange({
      start: 0,
      end: 1000,
    });

    var i = 0; // iterator for all search results
    var j = 0; // iterator for current result range 0..999

    while (j < currentRange.length) {
      // take the result row
      var result = currentRange[j];
      // and use it like this....
      var objRow = [];
      var arrayKeyValues = processJsonObject(result.getAllValues());

      for (var k = 0; k < result.columns.length; k++) {
        var colLabel = result.columns[k].label;
        var colJoin = result.columns[k].join;
        var colGroup = result.columns[k].summary;

        var colName = arrayKeyValues[k].key;
        var colValue = arrayKeyValues[k].value;

        objRow.push({
          name: colName,
          label: colLabel,
          value: colValue
        });
      }
      arrItems.push(objRow);
      // finally:
      i++;
      j++;
      if (j == 1000) {
        // check if it reaches 1000
        j = 0; // reset j an reload the next portion
        currentRange = resultSet.getRange({
          start: i,
          end: i + 1000,
        });
      }
    }
    //log.debug("arrItems:", arrItems);
    return arrItems;
  }
  return {
    ssResults: ssResults,
    compressOutput: compressOutput
  };
});
/*
ISTRUZIONI PER L'USO: 
ssResults(SavedSearch, dynamicFilters):
1 - ID della SavedSearch
2 - filtro aggiuntivo alla Saved Search

Esempio di utilizzo:
var originalInvoice = SS_MODULE.ssResults(ssCorrezioni, []);
for (j = 0; j < originalInvoice.length; j++){
    // Estraggo tutti gli elementi che hanno come label 'Customer ID'
    let oiCustomerId = originalInvoice[j].find(oI => oI['label'] === 'Customer ID');
}

// In alternativa faccio 2 cicli annidati per estrarre i valori.

2 - Create Filters:

var filtri = [];
var f1 = search.createFilter({
          name: 'internalid',
          operator: search.Operator.NONEOF,
          values: '35415295'
      });
  filtri.push(f1);
  filters.push(["custrecord_nexil_entity.type", "anyof", "CustJob"])

  var arrConFiltri = ssResults('customsearch_reso_gratuito', filtri);
  
*/

// LA COSTRUZIONE DEI FILTRI IN OR:
/*

// Carica la ricerca salvata
  var mySavedSearch = search.load({
    id: 'customsearch1319'
  });

  // Crea un'espressione di filtro che aggiunge condizioni in OR
  var filterExpression = [["subsidiary","anyof","1"],"OR",["displayname","startswith","*PRE"]];

  // Se la ricerca salvata ha già un'espressione di filtro, combinala con la nuova
 
    mySavedSearch.filterExpression = filterExpression;

  // Esegue la ricerca con i filtri aggiornati
  var searchResult = mySavedSearch.run().getRange({
    start: 0,
    end: 1000
  });


// IL PROBLEMA STA NELL'AGGIUNGERE QUESTI FILTRI AI FILTRI GIà PRESENTI NELLA SS ORIGINALE
// Test 1:

var f2 = {
      name: "subsidiary",
      operator: "anyof",
      values: [
         "1"
      ],
      formula: null,
      summarytype: null,
      isor: false,
      isnot: false,
      leftparens: 0,
      rightparens: 1
   }

var f1 = {
      name: "trandate",
      operator: "within",
      values: [
         "06/02/2024",
         "14/02/2024"
      ],
      formula: null,
      summarytype: null,
      isor: true,
      isnot: false,
      leftparens: 1,
      rightparens: 0
   }
var f12 = [f1,f2]

var x = ssResults('customsearchxxns_coe_max_due_dates', f12)


// filtri completi:
[
   {
      name: "type",
      operator: "anyof",
      values: [
         "CustInvc"
      ],
      isor: false,
      isnot: false,
      leftparens: 0,
      rightparens: 0
   },
   {
      name: "mainline",
      operator: "is",
      values: [
         "T"
      ],
      isor: false,
      isnot: false,
      leftparens: 0,
      rightparens: 0
   },
   {
      name: "taxline",
      operator: "is",
      values: [
         "F"
      ],
      isor: false,
      isnot: false,
      leftparens: 0,
      rightparens: 0
   },
   {
      name: "subsidiary",
      operator: "anyof",
      values: [
         "1"
      ],
      isor: true,
      isnot: false,
      leftparens: 1,
      rightparens: 0
   },
   {
      name: "datecreated",
      operator: "after",
      values: [
         "01/01/2024 10:59 pm"
      ],
      isor: false,
      isnot: false,
      leftparens: 0,
      rightparens: 1
   }
]


*/