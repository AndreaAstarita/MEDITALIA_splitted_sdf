/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 */
define(['N/file', 'N/render', 'N/xml', 'N/log'], function (file, render, xml, log) {
    function onRequest(context) {
        try {
            if (context.request.method !== 'GET') {
                throw new Error('Only GET method is supported');
            }

            // Step 1: Get and validate fileId
            var fileId = context.request.parameters.fileId;
            if (!fileId) {
                throw new Error('FileId parameter is required');
            }
            log.debug('FileId', fileId);

            // Step 2: Load the file
            var xmlFile;
            try {
                xmlFile = file.load({
                    id: fileId
                });
            } catch (loadError) {
                throw new Error('Failed to load file: ' + loadError.message);
            }
            log.debug('File loaded', {
                name: xmlFile.name,
                fileType: xmlFile.fileType
            });

            // Step 3: Validate file type
            if (xmlFile.fileType !== file.Type.XMLDOC) {
                throw new Error('Invalid file type. Expected XML file.');
            }

            // Step 4: Get XML content
            var xmlContent;
            try {
                xmlContent = xmlFile.getContents();
                // log.debug('XML Content', xmlContent);
            } catch (contentError) {
                throw new Error('Failed to get file contents: ' + contentError.message);
            }
            log.debug('XML Content Length', xmlContent.length);

            // Step 5: Validate XML content
            try {
                // Parse XML to validate it
                var xmlDoc = xml.Parser.fromString({
                    text: xmlContent
                });
                log.debug('XML Parsed Successfully', xmlDoc);
                // Extract body content
                var bodyNode = xmlDoc.getElementsByTagName({
                    tagName: 'body'
                })[0];
                log.debug('XML Body', bodyNode);
                var bodyContent = bodyNode.textContent;
                if(bodyContent === "\n\t\t\n\t") {
                    throw {
                        name: 'NO_LABELS',
                        message: 'Non sono state richieste etichette.'
                    };                }
            } catch (parseError) {
                if (parseError.name === 'NO_LABELS') {
                    throw parseError;
                }
                throw new Error('Invalid XML content: ' + parseError.message);
            }

            // Step 6: Generate PDF
            var pdfFile;
            try {
                pdfFile = render.xmlToPdf({
                    xmlString: xmlContent
                });
                log.debug('PDF Generated Successfully');
            } catch (pdfError) {
                log.error('PDF Generation Error', pdfError);
                throw new Error('PDF Generation Error', pdfError.message);
            }

            // Step 7: Send response
            try {
                context.response.writeFile({
                    file: pdfFile,
                    isInline: true
                });
                log.debug('Response sent successfully');
            } catch (responseError) {
                throw new Error('Failed to send response: ' + responseError.message);
            }

        } catch (e) {
            log.error({
                title: 'Error in Suitelet',
                details: e.message
            });

            // Send error response
            context.response.setHeader({
                name: 'Content-Type',
                value: 'text/plain'
            });

            context.response.write({
                output: e.message
            });
        }
    }

    return {
        onRequest: onRequest
    };
});
