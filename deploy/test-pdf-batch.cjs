const { test } = require('node:test');
const assert = require('node:assert/strict');
const { unzipSync } = require('fflate');

test('Armado de ZIP en memoria: sanitización, colisiones Unicode/case, integridad y rechazo 422', async () => {
  const { createServer } = await import('vite');
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error',
  });
  try {
    const { sanitizePdfFilename, buildInMemoryPdfZip } = await vite.ssrLoadModule('/src/shared/pdf/pdfZipBuilder.ts');
    const { PdfGenerationError } = await vite.ssrLoadModule('/src/shared/pdf/pdfError.ts');

    const rawName = 'Niño/Álvarez: *Año* <2026>? "Prueba" | 1°';
    const sanitized = sanitizePdfFilename(rawName);
    assert.equal(sanitized, 'Niño_Álvarez_ _Año_ _2026__ _Prueba_ _ 1°');
    assert.equal(sanitized.includes('ñ'), true);
    assert.equal(sanitized.includes('Á'), true);
    assert.equal(sanitized.includes('/'), false);
    assert.equal(sanitized.includes(':'), false);
    assert.equal(sanitized.includes('*'), false);
    assert.equal(sanitized.includes('<'), false);
    assert.equal(sanitized.includes('>'), false);
    assert.equal(sanitized.includes('?'), false);
    assert.equal(sanitized.includes('"'), false);
    assert.equal(sanitized.includes('|'), false);

    assert.throws(
      () => buildInMemoryPdfZip([]),
      (err) => err instanceof PdfGenerationError && err.status === 422
    );

    assert.throws(
      () => buildInMemoryPdfZip([
        { baseFilename: 'test.pdf', bytes: new Uint8Array(0) }
      ]),
      (err) => err instanceof PdfGenerationError && err.status === 422
    );

    const pdfA = new Uint8Array([37, 80, 68, 70, 45, 65]);
    const pdfB = new Uint8Array([37, 80, 68, 70, 45, 66]);

    const entry1 = {
      baseFilename: 'Prueba/Álvarez, Ana - BOLETIN 1 BIMESTRE.pdf',
      bytes: pdfA,
    };
    const entry2 = {
      baseFilename: 'prueba/álvarez, ana - BOLETIN 1 BIMESTRE.pdf'.normalize('NFD'),
      bytes: pdfB,
    };

    const zipBlob = buildInMemoryPdfZip([entry1, entry2]);
    assert.equal(zipBlob.type, 'application/zip');
    const zipBytes = new Uint8Array(await zipBlob.arrayBuffer());
    const unzipped = unzipSync(zipBytes);
    const filenames = Object.keys(unzipped);

    assert.equal(filenames.length, 2);
    assert.equal(filenames[0], 'Prueba_Álvarez, Ana - BOLETIN 1 BIMESTRE.pdf');
    assert.match(filenames[1], /\(2\)\.pdf$/);
    assert.deepEqual(unzipped[filenames[0]], pdfA);
    assert.deepEqual(unzipped[filenames[1]], pdfB);
  } finally {
    await vite.close();
  }
});

test('Árbol de carpetas por alumno (ZIP y directorio local), nombres de informes y control de envío', async () => {
  const { createServer } = await import('vite');
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error',
  });
  try {
    const { buildInMemoryPdfZip, sanitizePathSegment } = await vite.ssrLoadModule('/src/shared/pdf/pdfZipBuilder.ts');
    const { createScopedDirectoryWriter } = await vite.ssrLoadModule('/src/shared/pdf/pdfDirectoryWriter.ts');
    const { formatInformeZipFilename } = await vite.ssrLoadModule('/src/modules/informes/services/informePdf.service.ts');
    const {
      HITOS_DESCARGA_META,
      buildControlEnvioText,
      formatCursoPackageRootFolder,
      formatStudentFolderName,
    } = await vite.ssrLoadModule('/src/modules/descargas/models/descarga.model.ts');

    assert.equal(sanitizePathSegment('Gómez, Lucas... '), 'Gómez, Lucas');
    assert.equal(formatStudentFolderName('Álvarez', 'Lucas', 'Fallback'), 'Álvarez, Lucas');
    assert.equal(
      formatCursoPackageRootFolder('3° Grado', HITOS_DESCARGA_META.B4, 2026),
      '3° Grado - CIERRE 2026'
    );

    const zipFinal = formatInformeZipFilename({
      tipoInforme: 'CICLO_FINAL',
      curso: { nombre: '3° Grado' },
      materia: { nombre: 'Inglés', etiquetaPdf: 'Inglés' },
      ciclo: { ano: 2026 },
    });
    assert.equal(zipFinal, '3° Grado - INGLÉS - INFORME FINAL 2026.zip');

    const zip1B = formatInformeZipFilename({
      tipoInforme: 'PRIMER_BIMESTRE',
      curso: { nombre: '2° Grado' },
      materia: null,
      ciclo: { ano: 2026 },
    });
    assert.equal(zip1B, '2° Grado - INFORME 1 BIMESTRE 2026.zip');

    const pdf1 = new Uint8Array([37, 80, 68, 70, 49]);
    const pdf2 = new Uint8Array([37, 80, 68, 70, 50]);
    const controlText = buildControlEnvioText({
      verificacion: {
        cursoId: 'c1',
        cursoNombre: '3° Grado',
        nivel: 'PRIMARIO',
        cicloAno: 2026,
        hito: HITOS_DESCARGA_META.B4,
        rootFolderName: '3° Grado - CIERRE 2026',
        zipFilename: '3° Grado - PAQUETE CIERRE 2026.zip',
        totalAlumnosEvaluables: 1,
        totalDocumentos: 2,
        alumnos: [],
        alumnosBloqueados: [],
        alumnosExcluidos: [{ inscripcionId: 'e2', nombreCompleto: 'Pérez, Ana', fuentesExcluidas: ['Boletín 4.° Bimestre'] }],
        erroresCurso: [],
        habilitadoParaExportar: true,
      },
      exportadoEn: new Date('2026-12-06T12:00:00Z'),
      destinoLabel: 'Carpeta local',
      resultadosPorAlumno: [
        {
          folderName: 'Álvarez, Lucas',
          nombreCompleto: 'Álvarez, Lucas',
          archivos: ['Álvarez, Lucas - BOLETIN 4 BIMESTRE.pdf', 'Álvarez, Lucas - INFORME FINAL - INGLÉS.pdf'],
        },
      ],
    });
    assert.match(controlText, /Álvarez, Lucas \(2 PDF\)/);
    assert.match(controlText, /Pérez, Ana/);

    const structuredBlob = buildInMemoryPdfZip(
      [
        {
          baseFilename: 'Álvarez, Lucas - BOLETIN 4 BIMESTRE',
          bytes: pdf1,
          folderSegments: ['Álvarez, Lucas'],
        },
        {
          baseFilename: 'Álvarez, Lucas - INFORME FINAL - INGLÉS',
          bytes: pdf2,
          folderSegments: ['Álvarez, Lucas'],
        },
      ],
      {
        rootFolder: '3° Grado - CIERRE 2026',
        textFiles: [{ filename: '_Control_Envio.txt', content: controlText }],
      }
    );

    const unzipped = unzipSync(new Uint8Array(await structuredBlob.arrayBuffer()));
    assert.deepEqual(Object.keys(unzipped).sort(), [
      '3° Grado - CIERRE 2026/_Control_Envio.txt',
      '3° Grado - CIERRE 2026/Álvarez, Lucas/Álvarez, Lucas - BOLETIN 4 BIMESTRE.pdf',
      '3° Grado - CIERRE 2026/Álvarez, Lucas/Álvarez, Lucas - INFORME FINAL - INGLÉS.pdf',
    ]);

    const writtenFiles = new Map();
    const makeDirHandle = (prefix) => ({
      name: prefix || 'root',
      async getDirectoryHandle(name) {
        return makeDirHandle(prefix ? `${prefix}/${name}` : name);
      },
      async getFileHandle(name) {
        const fullPath = prefix ? `${prefix}/${name}` : name;
        return {
          async createWritable() {
            let saved = null;
            return {
              async write(data) {
                saved = data;
              },
              async close() {
                writtenFiles.set(fullPath, saved);
              },
            };
          },
        };
      },
    });

    const writer = await createScopedDirectoryWriter(makeDirHandle(''), '3° Grado - CIERRE 2026');
    await writer.writePdf({
      baseFilename: 'Álvarez, Lucas - BOLETIN 4 BIMESTRE',
      bytes: pdf1,
      folderSegments: ['Álvarez, Lucas'],
    });
    await writer.writeTextFile({ filename: '_Control_Envio.txt', content: controlText });

    assert.deepEqual(Array.from(writtenFiles.keys()).sort(), [
      '3° Grado - CIERRE 2026/_Control_Envio.txt',
      '3° Grado - CIERRE 2026/Álvarez, Lucas/Álvarez, Lucas - BOLETIN 4 BIMESTRE.pdf',
    ]);
  } finally {
    await vite.close();
  }
});
