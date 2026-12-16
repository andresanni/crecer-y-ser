const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

const context = vm.createContext({ module: { exports: {} } });
vm.runInContext(readFileSync('pb_hooks/lib/teacherAccess.js', 'utf8'), context);
const validate = vm.runInContext('documentDataIssues', context);
const record = data => ({
  getId: () => data.id || '',
  getString: key => data[key] || '',
  getInt: key => data[key] !== undefined ? data[key] : (key === 'bimestre_desde' ? 1 : key === 'bimestre_hasta' ? 4 : 0),
  getBool: key => Boolean(data[key]),
});
const student = { apellidos: 'Prueba', nombres: 'Ejemplo', dni: '00000000' };
const guardian = { apellidos: 'Prueba', nombres: 'Tutor' };
const enrollment = { posee_apoyos: 'NO', cuales_apoyos: '', promociono_con_acompanamiento: '-' };
const issues = (changes = {}, cutoff = 1, identity = student, tutor = guardian) => validate(record(identity), tutor, record({ ...enrollment, ...changes }), cutoff);

test('NO permite emitir sin detalle y sin promoción antes de cuarto', () => {
  for (const cutoff of [1, 2, 3]) assert.equal(issues({}, cutoff).length, 0);
  assert.equal(issues({ promociono_con_acompanamiento: 'NO' }, 4).length, 0);
  assert.equal(issues({ cuales_apoyos: 'Detalle residual' }).length, 0);
});

test('Apoyos sin especificar bloquean todos los cortes; SI requiere detalle real', () => {
  for (const value of ['', ' ', '-', '---']) {
    for (const cutoff of [1, 2, 3, 4]) {
      assert.ok(issues({ posee_apoyos: value }, cutoff).some(item => item.campo === 'apoyos.poseeApoyos'));
    }
    const result = issues({ posee_apoyos: 'SI', cuales_apoyos: value });
    assert.equal(result.length, 1);
    assert.equal(result[0].campo, 'apoyos.cualesApoyos');
    assert.equal(result[0].bimestre, 1);
  }
  assert.equal(issues({ posee_apoyos: 'SI', cuales_apoyos: 'Apoyo sintético' }).length, 0);
});

test('Promoción con acompañamiento es obligatoria sólo en cuarto', () => {
  for (const value of ['', '-', ' ', 'OTRO']) {
    const result = issues({ promociono_con_acompanamiento: value }, 4);
    assert.equal(result.length, 1);
    assert.equal(result[0].campo, 'apoyos.promocionoConAcompanamiento');
    assert.equal(result[0].bimestre, 4);
  }
  assert.equal(issues({ promociono_con_acompanamiento: 'SI' }, 4).length, 0);
});

test('Cada identidad impresa es obligatoria y los faltantes se acumulan sin exponer valores', () => {
  for (const field of ['apellidos', 'nombres', 'dni']) {
    for (const value of ['', '  ', '-', '---']) {
      const result = issues({}, 1, { ...student, [field]: value });
      assert.equal(result.length, 1);
      assert.equal(result[0].campo, `alumno.${field}`);
      assert.equal(result[0].origen, 'alumno');
    }
  }
  for (const field of ['apellidos', 'nombres']) {
    assert.equal(issues({}, 1, student, { ...guardian, [field]: '' })[0].campo, `responsable.${field}`);
  }
  assert.equal(issues({ posee_apoyos: '-' }, 4, {}, {}).length, 7);
});

test('La instantánea rechaza faltantes antes de devolver una huella o leer notas', () => {
  const snapshotContext = vm.createContext({ module: { exports: {} } });
  vm.runInContext(readFileSync('pb_hooks/lib/teacherAccess.js', 'utf8'), snapshotContext);
  vm.runInContext(`
    requireRecord = (_, collection) => ({
      getId: () => collection,
      getString: key => collection === 'inscripciones' && key === 'posee_apoyos' ? '-' : 'Prueba',
      getInt: () => 1
    });
    requireStaffWorkflow = () => ({});
    requireApproval = () => ({});
    evaluatePdfEligibility = () => ({ elegiblePorVisados: true, dependencias: [] });
    courseMaterials = () => [];
    findByFilter = (_, collection) => collection === 'alumno_responable' ? [{ getString: () => 'tutor' }] : [];
    studentSnapshot = () => { throw new Error('No debe leer notas con datos faltantes'); };
  `, snapshotContext);
  const result = snapshotContext.module.exports.buildDocumentSnapshot({}, 'enrollment', 'period');
  assert.equal(result.status, 422);
  assert.equal(result.body.codigo, 'DATOS_DOCUMENTALES_INCOMPLETOS');
  assert.equal(result.body.faltantes[0].campo, 'apoyos.poseeApoyos');
  assert.equal(result.body.huella, undefined);
  assert.match(result.body.message, /primer bimestre/);
});

test('Cursadas parciales y Altas Tardías exigen datos de procedencia y pases', () => {
  const lateIssues = issues({ bimestre_desde: 2 });
  assert.ok(lateIssues.some(item => item.campo === 'administrativo.escuelaInicial' && item.origen === 'cursada'));
  assert.ok(lateIssues.some(item => item.campo === 'administrativo.fechaIngresoInicial' && item.origen === 'cursada'));
  assert.ok(lateIssues.some(item => item.campo === 'administrativo.fechaEgresoInicial' && item.origen === 'cursada'));
  assert.ok(lateIssues.some(item => item.campo === 'administrativo.cambiosEscuela' && item.origen === 'cursada'));

  const flagOnlyLateIssues = issues({ es_alta_tardia: true, bimestre_desde: 1 });
  assert.equal(flagOnlyLateIssues.length, 4);

  const transferWithoutCause = JSON.stringify([{ fecha: '2026-05-18', causa: '', escuelaDestino: 'Colegio Crecer y Ser' }]);
  assert.ok(issues({
    es_alta_tardia: true,
    bimestre_desde: 1,
    escuela_inicial: 'Escuela N° 18 D.E 13',
    fecha_ingreso_inicial: '2026-02-25',
    fecha_egreso_inicial: '2026-05-15',
    cambios_escuela: transferWithoutCause,
  }).some(item => item.campo === 'administrativo.cambiosEscuela'));

  const validTransfers = JSON.stringify([{ fecha: '2026-05-18', causa: 'Motivos particulares', escuelaDestino: 'Colegio Crecer y Ser' }]);
  assert.equal(issues({
    es_alta_tardia: true,
    bimestre_desde: 2,
    escuela_inicial: 'Escuela N° 18 D.E 13',
    fecha_ingreso_inicial: '2026-02-25',
    fecha_egreso_inicial: '2026-05-15',
    cambios_escuela: validTransfers,
  }).length, 0);

  assert.equal(issues({
    es_alta_tardia: true,
    bimestre_desde: 1,
    escuela_inicial: 'Escuela N° 18 D.E 13',
    fecha_ingreso_inicial: '2026-02-25',
    fecha_egreso_inicial: '2026-05-15',
    cambios_escuela: validTransfers,
  }).length, 0);

  assert.equal(issues({ bimestre_hasta: 2 }).length, 0);

  assert.equal(issues({
    bimestre_hasta: 2,
    cambios_escuela: JSON.stringify([{ fecha: '2026-06-30', causa: 'Mudanza', escuelaDestino: 'Colegio San Martín' }]),
  }).length, 0);
});

test('Excepción temporal ciclo 2026 sin escuela previa omite solo los tres campos de procedencia', () => {
  const validTransfers = JSON.stringify([{ fecha: '2026-06-08', causa: 'Motivos Particulares', escuelaDestino: 'Crecer y Ser A- 1134' }]);
  assert.equal(issues({
    id: '6ct1wzjb1lw0zwl',
    es_alta_tardia: true,
    bimestre_desde: 2,
    cambios_escuela: validTransfers,
  }).length, 0);

  const missingTransfer = issues({
    id: '6ct1wzjb1lw0zwl',
    es_alta_tardia: true,
    bimestre_desde: 2,
  });
  assert.equal(missingTransfer.length, 1);
  assert.equal(missingTransfer[0].campo, 'administrativo.cambiosEscuela');

  const regularLateEntry = issues({
    id: 'otro_id_2026',
    es_alta_tardia: true,
    bimestre_desde: 2,
    cambios_escuela: validTransfers,
  });
  assert.equal(regularLateEntry.length, 3);
});
