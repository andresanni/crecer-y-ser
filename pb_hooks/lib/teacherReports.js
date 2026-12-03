function normalizeKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[áàäâ]/g, "a")
    .replace(/[éèëê]/g, "e")
    .replace(/[íìïî]/g, "i")
    .replace(/[óòöô]/g, "o")
    .replace(/[úùüû]/g, "u")
    .replace(/ñ/g, "n")
}

function stringValue(value, maxLength) {
  if (typeof value !== "string") return ""
  return value.trim().slice(0, maxLength)
}

function noStore(c) {
  c.response().header().set("Cache-Control", "no-store, max-age=0")
  c.response().header().set("Pragma", "no-cache")
}

function teacherLinkKey() {
  var key = $os.getenv("CYS_TEACHER_LINK_KEY")
  if (!key || key.length !== 32) {
    throw new InternalServerError("La clave de enlaces docentes no está configurada.")
  }
  return key
}

function findFirst(dao, collection, field, value) {
  try {
    return dao.findFirstRecordByData(collection, field, value)
  } catch (error) {
    return null
  }
}

function findByFilter(dao, collection, filter, sort, params) {
  return dao.findRecordsByFilter(collection, filter, sort || "", 0, 0, params || {})
}

function findFirstByFilter(dao, collection, filter, params) {
  try {
    return dao.findFirstRecordByFilter(collection, filter, params || {})
  } catch (error) {
    return null
  }
}

function findById(dao, collection, id) {
  if (!id || !/^[a-z0-9]{15}$/.test(id)) return null
  try {
    return dao.findRecordById(collection, id)
  } catch (error) {
    return null
  }
}

function requireRecord(dao, collection, id) {
  if (!id || !/^[a-z0-9]{15}$/.test(id)) {
    throw new BadRequestError("La referencia recibida no es válida.")
  }
  try {
    return dao.findRecordById(collection, id)
  } catch (error) {
    throw new BadRequestError("La referencia recibida no existe.")
  }
}

function parseJsonArray(record, fieldName) {
  if (!record) return []
  var raw = record.getString(fieldName)
  if (raw) {
    try {
      var parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed
    } catch (_) {}
  }
  var val = record.get(fieldName)
  if (Array.isArray(val)) return val
  if (val && typeof val.string === "function") {
    try {
      var fromRaw = JSON.parse(val.string())
      if (Array.isArray(fromRaw)) return fromRaw
    } catch (_) {}
  }
  return []
}

function cutoffTermForReportType(tipoInforme) {
  if (tipoInforme === "PRIMER_BIMESTRE") return 1
  if (tipoInforme === "PRIMER_CUATRIMESTRE") return 2
  if (tipoInforme === "CICLO_FINAL") return 4
  throw new BadRequestError("El tipo de informe no es válido.")
}

function requiresSpecialSubject(tipoInforme) {
  cutoffTermForReportType(tipoInforme)
  return tipoInforme === "CICLO_FINAL" || tipoInforme === "PRIMER_CUATRIMESTRE"
}

function classifySpecialSubject(name) {
  var normalized = normalizeKey(name)
  if (normalized.indexOf("educacion fisica") !== -1) {
    return { codigoEspecial: "EDUCACION_FISICA", ordenEspecial: 1, etiquetaPdf: "Educación Física" }
  }
  if (normalized.indexOf("artes visuales") !== -1) {
    return { codigoEspecial: "ARTES_VISUALES", ordenEspecial: 2, etiquetaPdf: "Artes Visuales" }
  }
  if (normalized.indexOf("ingles") !== -1) {
    return { codigoEspecial: "INGLES", ordenEspecial: 3, etiquetaPdf: "Inglés" }
  }
  if (normalized.indexOf("musica") !== -1) {
    return { codigoEspecial: "MUSICA", ordenEspecial: 4, etiquetaPdf: "Música" }
  }
  if (normalized.indexOf("tecnologia") !== -1) {
    return { codigoEspecial: "TECNOLOGIA", ordenEspecial: 5, etiquetaPdf: "Tecnología" }
  }
  return null
}

function listSpecialSubjects(dao) {
  var allSubjects = findByFilter(dao, "materias", "id != ''", "nombre", {})
  var result = []
  allSubjects.forEach((record) => {
    var meta = classifySpecialSubject(record.getString("nombre"))
    if (!meta) return
    result.push({
      id: record.getId(),
      nombre: record.getString("nombre"),
      codigoEspecial: meta.codigoEspecial,
      orden: meta.ordenEspecial
    })
  })
  result.sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre))
  return result
}

function requireSpecialSubject(dao, materiaId) {
  var record = requireRecord(dao, "materias", materiaId)
  var meta = classifySpecialSubject(record.getString("nombre"))
  if (!meta) {
    throw new BadRequestError("La materia seleccionada no corresponde a un área especial de informes.")
  }
  return record
}

function isKindergartenSpecialSubjectCode(codigoEspecial) {
  return (
    codigoEspecial === "EDUCACION_FISICA" ||
    codigoEspecial === "INGLES" ||
    codigoEspecial === "MUSICA"
  )
}

function isPrimaryCourse(dao, course, levelById) {
  var record = typeof course === "string" ? requireRecord(dao, "cursos", course) : course
  var levelId = record.getString("nivel_id")
  if (levelId) {
    if (levelById) {
      var cachedLevel = levelById[levelId]
      return cachedLevel ? /primar/i.test(cachedLevel.getString("nombre")) : false
    }
    try {
      var level = requireRecord(dao, "niveles", levelId)
      return /primar/i.test(level.getString("nombre"))
    } catch (_) {
      return false
    }
  }
  var name = (record.getString("nombre") || "").trim()
  if (/sala/i.test(name)) return false
  return /^[1-7]\.?\s*[°º]?$/.test(name) || /^([1-7])\.?\s*(?:[°º]|grado)?(?:\s|$)/i.test(name)
}

function isKindergartenCourse(dao, course, levelById) {
  var record = typeof course === "string" ? requireRecord(dao, "cursos", course) : course
  var levelId = record.getString("nivel_id")
  if (levelId) {
    if (levelById) {
      var cachedLevel = levelById[levelId]
      return cachedLevel ? /inic|jard[ií]n/i.test(cachedLevel.getString("nombre")) : false
    }
    try {
      var level = requireRecord(dao, "niveles", levelId)
      return /inic|jard[ií]n/i.test(level.getString("nombre"))
    } catch (_) {
      return false
    }
  }
  var name = (record.getString("nombre") || "").trim()
  return /sala/i.test(name)
}

function courseGradeNumber(course) {
  var name = course.getString("nombre") || ""
  if (/sala/i.test(name)) return 0
  var gradoRaw = course.getString("grado") || name
  var trimmed = String(gradoRaw).trim()
  var match = trimmed.match(/^([1-7])\.?\s*(?:[°º]|grado)?(?:\s|$)/i)
  return match ? Number(match[1]) : 0
}

function courseSortWeight(course) {
  if (!course) return 999
  var orden = course.getInt("orden")
  if (orden > 0) return orden
  var name = (course.getString("nombre") || "").trim()
  if (/sala.*2.*3/i.test(name)) return 2
  if (/sala.*4.*5/i.test(name)) return 4
  var grade = courseGradeNumber(course)
  if (grade > 0) return 10 + grade
  return 99
}

function compareCourses(a, b) {
  var weightDiff = courseSortWeight(a) - courseSortWeight(b)
  if (weightDiff !== 0) return weightDiff
  var gradeDiff = (a ? courseGradeNumber(a) : 99) - (b ? courseGradeNumber(b) : 99)
  if (gradeDiff !== 0) return gradeDiff
  return (a ? a.getString("nombre") : "").localeCompare(b ? b.getString("nombre") : "")
}

function courseDisplayGrado(course, isInicial) {
  var rawGrado = (course.getString("grado") || "").trim()
  if (!isInicial) return rawGrado
  if (rawGrado) return rawGrado
  return (course.getString("nombre") || "").trim().replace(/^sala\s+de\s+/i, "").trim()
}

function courseDisplayTurno(course, isInicial) {
  if (isInicial) return "J.C"
  return course.getString("turno")
}

function usesAbcdScaleTemplate(templateCode) {
  var normalized = String(templateCode || "").trim().toUpperCase()
  return normalized.indexOf("ED_FISICA") !== -1 && normalized.indexOf("INICIAL") === -1
}

function resolveTemplate(dao, tipoInforme, course, materiaId) {
  var isInicial = isKindergartenCourse(dao, course)
  if (tipoInforme === "CICLO_FINAL") {
    if (!materiaId) return null
    if (isInicial) {
      var subject = findById(dao, "materias", materiaId)
      var subjectMeta = subject ? classifySpecialSubject(subject.getString("nombre")) : null
      if (!subjectMeta || !isKindergartenSpecialSubjectCode(subjectMeta.codigoEspecial)) {
        return null
      }
      var inicialCandidates = findByFilter(
        dao,
        "plantillas_informe",
        "tipo_informe = 'CICLO_FINAL' && materia_id = {:materiaId} && grado_desde = 0 && grado_hasta = 0",
        "codigo",
        { materiaId: materiaId }
      )
      return inicialCandidates.length > 0 ? inicialCandidates[0] : null
    }
    var grade = courseGradeNumber(course)
    if (grade === 0) return null
    var candidates = findByFilter(
      dao,
      "plantillas_informe",
      "tipo_informe = 'CICLO_FINAL' && materia_id = {:materiaId} && grado_desde >= 1 && grado_desde <= {:grade} && grado_hasta >= {:grade}",
      "codigo",
      { materiaId: materiaId, grade: grade }
    )
    if (candidates.length === 0) return null
    candidates.sort((a, b) => {
      var spanA = a.getInt("grado_hasta") - a.getInt("grado_desde")
      var spanB = b.getInt("grado_hasta") - b.getInt("grado_desde")
      if (spanA !== spanB) return spanA - spanB
      return a.getString("codigo").localeCompare(b.getString("codigo"))
    })
    return candidates[0]
  }
  if (isInicial) return null
  var nonFinalGrade = courseGradeNumber(course)
  if (nonFinalGrade === 0) return null
  var matches = findByFilter(
    dao,
    "plantillas_informe",
    "tipo_informe = {:tipo} && grado_desde >= 1 && grado_desde <= {:grade} && grado_hasta >= {:grade}",
    "codigo",
    { tipo: tipoInforme, grade: nonFinalGrade }
  )
  if (matches.length > 0) return matches[0]
  return findFirst(dao, "plantillas_informe", "codigo", "CONDUCTA_ESTANDAR_26")
}

function templateItems(dao, plantillaId) {
  return findByFilter(
    dao,
    "items_plantilla_informe",
    "plantilla_id = {:plantillaId}",
    "orden_visual,id",
    { plantillaId: plantillaId }
  )
}

var DESEMPENO_PRIMER_CICLO = [
  { codigo: "NO_ALCANZO", etiqueta: "No Alcanzó los objetivos" },
  { codigo: "EN_PROCESO", etiqueta: "En proceso" },
  { codigo: "ALCANZADO", etiqueta: "Alcanzado" },
  { codigo: "AVANZADO", etiqueta: "Avanzado" },
  { codigo: "DESTACADO", etiqueta: "Destacado" },
  { codigo: "NO_CORRESPONDE", etiqueta: "No corresponde" }
]

var DESEMPENO_SEGUNDO_CICLO = [
  { codigo: "NO_ALCANZO_1", etiqueta: "No Alcanzó Los Objetivos 1" },
  { codigo: "NO_ALCANZO_2", etiqueta: "No Alcanzó Los Objetivos 2" },
  { codigo: "NO_ALCANZO_3", etiqueta: "No Alcanzó Los Objetivos 3" },
  { codigo: "EN_PROCESO_4", etiqueta: "En Proceso 4" },
  { codigo: "EN_PROCESO_5", etiqueta: "En Proceso 5" },
  { codigo: "ALCANZADO_6", etiqueta: "Alcanzado 6" },
  { codigo: "ALCANZADO_7", etiqueta: "Alcanzado 7" },
  { codigo: "AVANZADO_8", etiqueta: "Avanzado 8" },
  { codigo: "AVANZADO_9", etiqueta: "Avanzado 9" },
  { codigo: "DESTACADO_10", etiqueta: "Destacado 10" },
  { codigo: "NO_CORRESPONDE", etiqueta: "No Corresponde" }
]

function resolveDesempenoGeneralScale(record, course) {
  if (!record.getBool("requiere_desempeno_general")) return []
  if (course) {
    return courseGradeNumber(course) >= 4 ? DESEMPENO_SEGUNDO_CICLO : DESEMPENO_PRIMER_CICLO
  }
  var stored = parseJsonArray(record, "escala_desempeno_general")
  return stored.length > 0 ? stored : DESEMPENO_PRIMER_CICLO
}

function isInverseConductItemText(text) {
  var normalized = normalizeKey(text)
  var keywords = [
    "dificultades",
    "agresion",
    "descalifica",
    "resistencia",
    "dispersa",
    "deja dispersar",
    "habla cuando",
    "convers",
    "interrumpe"
  ]
  return keywords.some((kw) => normalized.indexOf(kw) !== -1)
}

function classifyReportItemResponse(templateCode, itemText, valorCodigo) {
  var code = String(valorCodigo || "").trim().toUpperCase()
  if (!code) return null
  if (code === "ALCANZADO") return "verde"
  if (code === "EN_PROCESO") return "amarillo"
  if (code === "NO_ALCANZADO") return "rojo"
  if (usesAbcdScaleTemplate(templateCode) || code === "A" || code === "B" || code === "C" || code === "D") {
    if (code === "D" || code === "C") return "verde"
    if (code === "B") return "amarillo"
    if (code === "A") return "neutro"
  }
  if (code === "SIEMPRE" || code === "A_VECES" || code === "NUNCA") {
    if (code === "A_VECES") return "amarillo"
    var inverse = isInverseConductItemText(itemText)
    if (code === "SIEMPRE") return inverse ? "rojo" : "verde"
    if (code === "NUNCA") return inverse ? "verde" : "rojo"
  }
  return "neutro"
}

function classifyGeneralPerformanceBand(generalCode) {
  var code = String(generalCode || "").trim().toUpperCase()
  if (!code || code === "NO_CORRESPONDE" || code === "NC") return null
  if (
    code === "DESTACADO" ||
    code === "DESTACADO_10" ||
    code === "AVANZADO" ||
    code === "AVANZADO_9" ||
    code === "AVANZADO_8"
  ) {
    return "ALTO"
  }
  if (code === "ALCANZADO" || code === "ALCANZADO_7" || code === "ALCANZADO_6") {
    return "MEDIO"
  }
  if (code === "EN_PROCESO" || code === "EN_PROCESO_5" || code === "EN_PROCESO_4") {
    return "PROCESO"
  }
  if (
    code === "NO_ALCANZO" ||
    code === "NO_ALCANZO_3" ||
    code === "NO_ALCANZO_2" ||
    code === "NO_ALCANZO_1"
  ) {
    return "BAJO"
  }
  return null
}

function computeCourseReviewInsights(templateCode, requiresGeneral, items, studentEntries) {
  var normalizedTpl = String(templateCode || "").trim().toUpperCase()
  var isEdFisica = usesAbcdScaleTemplate(normalizedTpl)
  var itemById = {}
  var itemStatsById = {}

  items.forEach((item) => {
    var id = typeof item.getId === "function" ? item.getId() : item.id
    var texto = typeof item.getString === "function" ? item.getString("texto") : item.texto
    var ordenVisual = typeof item.getInt === "function" ? item.getInt("orden_visual") : item.ordenVisual
    itemById[id] = { id: id, texto: texto, ordenVisual: ordenVisual }
    itemStatsById[id] = { workedCount: 0, aCount: 0 }
  })

  if (isEdFisica) {
    studentEntries.forEach((entry) => {
      var seenForStudent = {}
      ;(entry.respuestas || []).forEach((resp) => {
        if (!itemById[resp.itemId] || seenForStudent[resp.itemId]) return
        seenForStudent[resp.itemId] = true
        var code = String(resp.valorCodigo || "").trim().toUpperCase()
        if (!code) return
        if (code === "A") {
          itemStatsById[resp.itemId].aCount += 1
        } else {
          itemStatsById[resp.itemId].workedCount += 1
        }
      })
    })
  }

  var isolatedAItemIds = {}
  if (isEdFisica) {
    Object.keys(itemStatsById).forEach((itemId) => {
      var stats = itemStatsById[itemId]
      var total = stats.workedCount + stats.aCount
      if (
        stats.workedCount >= 2 &&
        stats.aCount >= 1 &&
        stats.aCount < stats.workedCount &&
        stats.aCount <= Math.max(2, Math.floor(total * 0.25))
      ) {
        isolatedAItemIds[itemId] = true
      }
    })
  }

  var byKey = {}
  var alumnosConRojos = 0
  var alumnosConAmarillos = 0
  var alumnosConDisonancias = 0
  var alumnosConAtencion = 0

  studentEntries.forEach((entry) => {
    var semaforo = { verde: 0, amarillo: 0, rojo: 0, neutro: 0 }
    var itemsAisladosIds = []
    var isolatedOrders = []
    var seenForStudent = {}

    ;(entry.respuestas || []).forEach((resp) => {
      var item = itemById[resp.itemId]
      if (!item || seenForStudent[resp.itemId]) return
      seenForStudent[resp.itemId] = true
      var tone = classifyReportItemResponse(normalizedTpl, item.texto, resp.valorCodigo)
      if (tone) {
        semaforo[tone] += 1
      }
      var code = String(resp.valorCodigo || "").trim().toUpperCase()
      if (isolatedAItemIds[resp.itemId] && code === "A") {
        itemsAisladosIds.push(resp.itemId)
        isolatedOrders.push(item.ordenVisual)
      }
    })

    var disonancias = []
    var band = requiresGeneral ? classifyGeneralPerformanceBand(entry.desempenoGeneralValor) : null

    if (band === "ALTO" && (semaforo.rojo >= 1 || (isEdFisica && semaforo.amarillo >= 2))) {
      disonancias.push({
        codigo: "NOTA_ALTA_CON_ROJOS",
        mensaje: "Desempeño general alto con valoración baja en algún indicador."
      })
    }

    if (
      semaforo.verde > 0 &&
      semaforo.amarillo === 0 &&
      semaforo.rojo === 0 &&
      (band === "PROCESO" || band === "BAJO")
    ) {
      disonancias.push({
        codigo: "TODO_VERDE_NOTA_BAJA",
        mensaje: "Todos los indicadores logrados con desempeño general en proceso o bajo."
      })
    }

    if (
      semaforo.rojo > semaforo.verde + semaforo.amarillo &&
      (band === "MEDIO" || band === "ALTO")
    ) {
      disonancias.push({
        codigo: "MAYORIA_ROJA_NOTA_APROBADA",
        mensaje: "Predominio de indicadores bajos con desempeño general alcanzado o superior."
      })
    }

    if (itemsAisladosIds.length > 0) {
      isolatedOrders.sort((a, b) => a - b)
      disonancias.push({
        codigo: "ITEM_A_AISLADO",
        mensaje:
          "Registra «A» (no trabajado) en " +
          (isolatedOrders.length > 1 ? "los ítems " : "el ítem ") +
          isolatedOrders.join(", ") +
          " mientras el resto del curso tiene calificación."
      })
    }

    if (semaforo.rojo > 0) alumnosConRojos += 1
    if (semaforo.amarillo > 0) alumnosConAmarillos += 1
    if (disonancias.length > 0) alumnosConDisonancias += 1
    if (semaforo.rojo > 0 || disonancias.length > 0) alumnosConAtencion += 1

    byKey[entry.key] = {
      semaforo: semaforo,
      disonancias: disonancias,
      itemsAisladosIds: itemsAisladosIds
    }
  })

  return {
    byKey: byKey,
    resumenCurso: {
      alumnosConRojos: alumnosConRojos,
      alumnosConAmarillos: alumnosConAmarillos,
      alumnosConDisonancias: alumnosConDisonancias,
      alumnosConAtencion: alumnosConAtencion
    }
  }
}

function formatTemplateTableTitle(raw) {
  return String(raw || "").trim().replace(/\b(?:educaci[oó]n|ed\.?)\s+musical\b/gi, "Música")
}

function templateDto(record, course) {
  return {
    id: record.getId(),
    codigo: record.getString("codigo"),
    tipoInforme: record.getString("tipo_informe"),
    materiaId: record.getString("materia_id") || null,
    gradoDesde: record.getInt("grado_desde"),
    gradoHasta: record.getInt("grado_hasta"),
    tituloTabla: formatTemplateTableTitle(record.getString("titulo_tabla")),
    escalaItems: parseJsonArray(record, "escala_items"),
    mostrarLeyendaEscala: record.getBool("mostrar_leyenda_escala"),
    requiereDesempenoGeneral: record.getBool("requiere_desempeno_general"),
    escalaDesempenoGeneral: resolveDesempenoGeneralScale(record, course),
    permiteObservaciones: record.getBool("permite_observaciones")
  }
}

function itemDto(record) {
  return {
    id: record.getId(),
    plantillaId: record.getString("plantilla_id"),
    bloqueNombre: record.getString("bloque_nombre") || null,
    bloqueOrden: record.getInt("bloque_orden") || null,
    ordenVisual: record.getInt("orden_visual"),
    pagina: record.getInt("pagina") || 1,
    texto: record.getString("texto")
  }
}

function defaultReportEvaluable(enrollment) {
  return enrollment.getString("estado") !== "Baja"
}

function reportRosterOverridesForCycle(dao, cycleId, tipoInforme) {
  var map = {}
  try {
    var rows = findByFilter(
      dao,
      "nomina_informe_alumno",
      "tipo_informe = {:tipo} && inscripcion_id.ciclo_id = {:cycleId}",
      "",
      { tipo: tipoInforme, cycleId: cycleId }
    )
    rows.forEach((record) => {
      map[record.getString("inscripcion_id")] = record.getBool("evaluable")
    })
  } catch (_) {}
  return map
}

function reportRosterOverridesForCourse(dao, courseId, cycleId, tipoInforme) {
  var map = {}
  try {
    var rows = findByFilter(
      dao,
      "nomina_informe_alumno",
      "tipo_informe = {:tipo} && inscripcion_id.curso_id = {:courseId} && inscripcion_id.ciclo_id = {:cycleId}",
      "",
      { tipo: tipoInforme, courseId: courseId, cycleId: cycleId }
    )
    rows.forEach((record) => {
      map[record.getString("inscripcion_id")] = record.getBool("evaluable")
    })
  } catch (_) {}
  return map
}

function enrollmentParticipatesInReport(enrollment, overrideMap) {
  var id = enrollment.getId()
  if (overrideMap && Object.prototype.hasOwnProperty.call(overrideMap, id)) {
    return Boolean(overrideMap[id])
  }
  return defaultReportEvaluable(enrollment)
}

function isEnrollmentEvaluableForReport(dao, enrollment, tipoInforme) {
  try {
    var overrideRecord = findFirstByFilter(
      dao,
      "nomina_informe_alumno",
      "inscripcion_id = {:inscripcionId} && tipo_informe = {:tipo}",
      { inscripcionId: enrollment.getId(), tipo: tipoInforme }
    )
    if (overrideRecord) {
      return overrideRecord.getBool("evaluable")
    }
  } catch (_) {}
  return defaultReportEvaluable(enrollment)
}

function courseEnrollments(dao, courseId, cycleId) {
  return findByFilter(
    dao,
    "inscripciones",
    "curso_id = {:courseId} && ciclo_id = {:cycleId}",
    "numero_orden",
    { courseId: courseId, cycleId: cycleId }
  )
}

function evaluableEnrollmentsForScope(dao, courseId, cycleId, tipoInforme) {
  cutoffTermForReportType(tipoInforme)
  var overrides = reportRosterOverridesForCourse(dao, courseId, cycleId, tipoInforme)
  return courseEnrollments(dao, courseId, cycleId).filter((enrollment) =>
    enrollmentParticipatesInReport(enrollment, overrides)
  )
}

function findWorkflow(dao, cicloId, tipoInforme, cursoId, materiaId) {
  var normalizedMateriaId = materiaId || ""
  if (normalizedMateriaId) {
    return findFirstByFilter(
      dao,
      "instancias_informe",
      "ciclo_id = {:cicloId} && tipo_informe = {:tipoInforme} && curso_id = {:cursoId} && materia_id = {:materiaId}",
      {
        cicloId: cicloId,
        tipoInforme: tipoInforme,
        cursoId: cursoId,
        materiaId: normalizedMateriaId
      }
    )
  }
  return findFirstByFilter(
    dao,
    "instancias_informe",
    "ciclo_id = {:cicloId} && tipo_informe = {:tipoInforme} && curso_id = {:cursoId} && materia_id = ''",
    {
      cicloId: cicloId,
      tipoInforme: tipoInforme,
      cursoId: cursoId
    }
  )
}

function workflowDto(record) {
  return {
    id: record.getId(),
    cicloId: record.getString("ciclo_id"),
    tipoInforme: record.getString("tipo_informe"),
    cursoId: record.getString("curso_id"),
    materiaId: record.getString("materia_id") || null,
    plantillaId: record.getString("plantilla_id"),
    estado: record.getString("estado"),
    docenteNombre: record.getString("docente_nombre"),
    docenteApellido: record.getString("docente_apellido"),
    revision: record.getInt("revision"),
    enviadoAt: record.getString("enviado_at") || null,
    enviadoPor: record.getString("enviado_por") || null
  }
}

function tokenInstanceIds(record) {
  if (!record) return []
  var ids = []
  var seen = {}
  var pushId = function (id) {
    if (typeof id !== "string") return
    var trimmed = id.trim()
    if (!trimmed || seen[trimmed]) return
    seen[trimmed] = true
    ids.push(trimmed)
  }
  try {
    var slice = record.getStringSlice("instancia_ids")
    if (Array.isArray(slice)) {
      slice.forEach(pushId)
    }
  } catch (_) {}
  var parsed = parseJsonArray(record, "instancia_ids")
  parsed.forEach(pushId)
  pushId(record.getString("instancia_id"))
  return ids
}

function tokenWorkflows(dao, record) {
  var ids = tokenInstanceIds(record)
  var workflows = []
  ids.forEach((id) => {
    var wf = findById(dao, "instancias_informe", id)
    if (wf && wf.getString("estado") === "BORRADOR_DOCENTE") {
      workflows.push(wf)
    }
  })
  workflows.sort((a, b) => {
    var courseA = findById(dao, "cursos", a.getString("curso_id"))
    var courseB = findById(dao, "cursos", b.getString("curso_id"))
    var courseDiff = compareCourses(courseA, courseB)
    if (courseDiff !== 0) return courseDiff
    return a.getId().localeCompare(b.getId())
  })
  return workflows
}

function tokenDto(record, workflowsOrSingle, activeWorkflow) {
  var workflows = Array.isArray(workflowsOrSingle)
    ? workflowsOrSingle
    : workflowsOrSingle
      ? [workflowsOrSingle]
      : []
  var primary = activeWorkflow || workflows[0]
  return {
    id: record.getId(),
    instanciaId: primary ? primary.getId() : record.getString("instancia_id"),
    instanciaIds: workflows.length > 0 ? workflows.map((w) => w.getId()) : tokenInstanceIds(record),
    cicloId: primary ? primary.getString("ciclo_id") : "",
    tipoInforme: primary ? primary.getString("tipo_informe") : "",
    cursoId: primary ? primary.getString("curso_id") : "",
    cursoIds: workflows.map((w) => w.getString("curso_id")),
    materiaId: primary ? primary.getString("materia_id") || null : null,
    docenteNombre: primary ? primary.getString("docente_nombre") : "",
    docenteApellido: primary ? primary.getString("docente_apellido") : "",
    tokenPrefijo: record.getString("token_prefijo"),
    recuperable: Boolean(record.getString("token_cifrado"))
  }
}

function approvalDto(approval) {
  return {
    inscripcionId: approval.getString("inscripcion_id"),
    estado: approval.getString("estado"),
    generacionVisado: approval.getInt("generacion_visado"),
    revisionContenido: approval.getInt("revision_contenido"),
    revisionVisada: approval.getString("estado") === "VISADO" ? approval.getInt("revision_visada") : null,
    visadoAt: approval.getString("visado_at") || null,
    visadoPor: approval.getString("visado_por") || null
  }
}

function assignSecret(record) {
  var alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"
  var secret = "cys_" + $security.randomStringWithAlphabet(43, alphabet)
  var hash = $security.sha256(secret)
  record.set("token", hash)
  record.set("token_hash", hash)
  record.set("token_prefijo", secret.slice(0, 12))
  record.set("token_cifrado", $security.encrypt(secret, teacherLinkKey()))
  return secret
}

function detachInstancesFromTokens(dao, instanciaIds, exceptId) {
  var removeSet = {}
  ;(Array.isArray(instanciaIds) ? instanciaIds : [instanciaIds]).forEach((id) => {
    if (typeof id === "string" && id.trim() !== "") {
      removeSet[id.trim()] = true
    }
  })
  var allTokens = findByFilter(dao, "tokens_acceso_informe", "id != ''", "", {})
  allTokens.forEach((token) => {
    if (exceptId && token.getId() === exceptId) return
    var currentIds = tokenInstanceIds(token)
    var hasRemoved = currentIds.some((id) => Boolean(removeSet[id]))
    if (!hasRemoved) return
    var remaining = currentIds.filter((id) => !removeSet[id])
    if (remaining.length === 0) {
      dao.deleteRecord(token)
    } else {
      token.set("instancia_id", remaining[0])
      token.set("instancia_ids", remaining)
      dao.saveRecord(token)
    }
  })
}

function validateAccessRecord(record) {
  if (!record || tokenInstanceIds(record).length === 0) {
    throw new UnauthorizedError("El enlace no es válido o ya no está disponible.")
  }
  return record
}

function requireAccess(c) {
  noStore(c)
  var secret = c.request().header.get("X-CYS-Teacher-Token")
  if (!secret || secret.length < 20 || secret.length > 160) {
    throw new UnauthorizedError("El enlace no es válido o ya no está disponible.")
  }
  var dao = $app.dao()
  var record = findFirst(dao, "tokens_acceso_informe", "token_hash", $security.sha256(secret))
  return validateAccessRecord(record)
}

function requireDraftWorkflows(dao, access) {
  var workflows = tokenWorkflows(dao, access)
  if (workflows.length === 0) {
    throw new ForbiddenError("La carga docente ya no admite modificaciones.")
  }
  return workflows
}

function resolveRequestedDraftWorkflow(dao, access, requestedInstanciaId, requestedCursoId) {
  var workflows = requireDraftWorkflows(dao, access)
  var instId = stringValue(requestedInstanciaId, 15)
  if (instId) {
    var byId = workflows.find((w) => w.getId() === instId)
    if (!byId) {
      throw new ForbiddenError("El curso solicitado no pertenece a este enlace o ya fue enviado.")
    }
    return { active: byId, all: workflows }
  }
  var cId = stringValue(requestedCursoId, 15)
  if (cId) {
    var byCourse = workflows.find((w) => w.getString("curso_id") === cId)
    if (!byCourse) {
      throw new ForbiddenError("El curso solicitado no pertenece a este enlace o ya fue enviado.")
    }
    return { active: byCourse, all: workflows }
  }
  return { active: workflows[0], all: workflows }
}

function requireDraftWorkflowForEnrollment(dao, access, enrollmentId) {
  var enrollment = requireRecord(dao, "inscripciones", enrollmentId)
  var workflows = requireDraftWorkflows(dao, access)
  var workflow = workflows.find(
    (w) =>
      w.getString("curso_id") === enrollment.getString("curso_id") &&
      w.getString("ciclo_id") === enrollment.getString("ciclo_id")
  )
  if (!workflow) {
    throw new ForbiddenError("El alumno no pertenece al alcance activo de este enlace.")
  }
  if (!isEnrollmentEvaluableForReport(dao, enrollment, workflow.getString("tipo_informe"))) {
    throw new ForbiddenError("El alumno no pertenece al alcance evaluable de este informe.")
  }
  return { workflow: workflow, enrollment: enrollment }
}

function requireStaffWorkflowById(dao, instanciaId) {
  var workflow = requireRecord(dao, "instancias_informe", instanciaId)
  if (workflow.getString("estado") !== "CONTROL_DIRECTIVO") {
    throw new ForbiddenError("El informe todavía no se encuentra bajo control directivo.")
  }
  return workflow
}

function requireEnrollmentForWorkflow(dao, workflow, enrollmentId) {
  var enrollment = requireRecord(dao, "inscripciones", enrollmentId)
  if (
    enrollment.getString("curso_id") !== workflow.getString("curso_id") ||
    enrollment.getString("ciclo_id") !== workflow.getString("ciclo_id")
  ) {
    throw new ForbiddenError("El alumno no pertenece al alcance evaluable de este informe.")
  }
  if (isEnrollmentEvaluableForReport(dao, enrollment, workflow.getString("tipo_informe"))) {
    return enrollment
  }
  var existingApproval = findFirstByFilter(
    dao,
    "visados_informe",
    "instancia_id = {:instanciaId} && inscripcion_id = {:inscripcionId}",
    { instanciaId: workflow.getId(), inscripcionId: enrollment.getId() }
  )
  if (existingApproval) {
    return enrollment
  }
  throw new ForbiddenError("El alumno no pertenece al alcance evaluable de este informe.")
}

function allowedScaleCodesMap(scaleArray) {
  var map = {}
  if (!Array.isArray(scaleArray)) return map
  scaleArray.forEach((entry) => {
    if (entry && typeof entry.codigo === "string" && entry.codigo.trim() !== "") {
      map[entry.codigo.trim()] = entry
    }
  })
  return map
}

function allowedItemsMap(items) {
  var map = {}
  items.forEach((item) => {
    map[item.getId()] = item
  })
  return map
}

function studentEvaluationSnapshot(dao, workflow, template, items, enrollment) {
  var course = requireRecord(dao, "cursos", workflow.getString("curso_id"))
  var tDto = templateDto(template, course)
  var validItemScale = allowedScaleCodesMap(tDto.escalaItems)
  var validGeneralScale = allowedScaleCodesMap(tDto.escalaDesempenoGeneral)
  var itemMap = allowedItemsMap(items)

  var evaluation = findFirstByFilter(
    dao,
    "evaluaciones_informe",
    "instancia_id = {:instanciaId} && inscripcion_id = {:inscripcionId}",
    { instanciaId: workflow.getId(), inscripcionId: enrollment.getId() }
  )

  var responses = []
  var answeredItemIds = {}
  if (evaluation) {
    var rawResponses = findByFilter(
      dao,
      "respuestas_item_informe",
      "evaluacion_informe_id = {:evalId}",
      "",
      { evalId: evaluation.getId() }
    )
    rawResponses.forEach((record) => {
      var itemId = record.getString("item_id")
      var code = record.getString("valor_codigo")
      if (!itemMap[itemId] || !validItemScale[code]) return
      answeredItemIds[itemId] = code
      responses.push({
        itemId: itemId,
        valorCodigo: code
      })
    })
  }

  responses.sort((a, b) => {
    var orderA = itemMap[a.itemId] ? itemMap[a.itemId].getInt("orden_visual") : 0
    var orderB = itemMap[b.itemId] ? itemMap[b.itemId].getInt("orden_visual") : 0
    return orderA - orderB
  })

  var generalCode = evaluation ? evaluation.getString("desempeno_general_valor") : ""
  var generalValid = !tDto.requiereDesempenoGeneral || Boolean(generalCode && validGeneralScale[generalCode])
  var itemsRespondidos = Object.keys(answeredItemIds).length
  var allItemsAnswered = items.length > 0 && items.every((item) => Boolean(answeredItemIds[item.getId()]))

  return {
    inscripcionId: enrollment.getId(),
    completo: allItemsAnswered && generalValid,
    itemsRespondidos: itemsRespondidos,
    totalItems: items.length,
    desempenoGeneralCompleto: generalValid,
    evaluacion: {
      id: evaluation ? evaluation.getId() : null,
      desempenoGeneralValor: generalCode || null,
      observaciones: evaluation ? evaluation.getString("observaciones") : "",
      respuestas: responses
    }
  }
}

function saveStudentEvaluation(txDao, workflow, template, items, enrollment, input, requireComplete) {
  var course = requireRecord(txDao, "cursos", workflow.getString("curso_id"))
  var tDto = templateDto(template, course)
  var validItemScale = allowedScaleCodesMap(tDto.escalaItems)
  var validGeneralScale = allowedScaleCodesMap(tDto.escalaDesempenoGeneral)
  var itemMap = allowedItemsMap(items)

  var submittedResponses = Array.isArray(input.respuestas) ? input.respuestas : []
  if (submittedResponses.length > items.length + 10) {
    throw new BadRequestError("Se recibieron demasiadas respuestas de ítems.")
  }

  var normalizedResponses = []
  var submittedItemMap = {}
  submittedResponses.forEach((entry) => {
    if (!entry || typeof entry !== "object") return
    var itemId = stringValue(entry.itemId, 15)
    var code = stringValue(entry.valorCodigo, 40)
    if (!code) return
    if (!itemMap[itemId]) {
      throw new BadRequestError("Un ítem calificado no pertenece a la plantilla del informe.")
    }
    if (!validItemScale[code]) {
      throw new BadRequestError("El valor calificado no pertenece a la escala de ítems de la plantilla.")
    }
    if (!submittedItemMap[itemId]) {
      normalizedResponses.push({ itemId: itemId, valorCodigo: code })
    } else {
      normalizedResponses.forEach((existing) => {
        if (existing.itemId === itemId) existing.valorCodigo = code
      })
    }
    submittedItemMap[itemId] = code
  })

  var generalValue = stringValue(input.desempenoGeneralValor, 40)
  if (!tDto.requiereDesempenoGeneral) {
    generalValue = ""
  } else if (generalValue && !validGeneralScale[generalValue]) {
    throw new BadRequestError("El valor de desempeño general no pertenece a la escala habilitada.")
  }

  if (requireComplete) {
    if (items.some((item) => !submittedItemMap[item.getId()])) {
      throw new BadRequestError("Todos los ítems de la plantilla son obligatorios.")
    }
    if (tDto.requiereDesempenoGeneral && !generalValue) {
      throw new BadRequestError("La calificación de Desempeño General es obligatoria.")
    }
  }

  var observations = tDto.permiteObservaciones ? stringValue(input.observaciones, 1000) : ""

  var evaluation = findFirstByFilter(
    txDao,
    "evaluaciones_informe",
    "instancia_id = {:instanciaId} && inscripcion_id = {:inscripcionId}",
    { instanciaId: workflow.getId(), inscripcionId: enrollment.getId() }
  )
  if (!evaluation) {
    evaluation = new Record(txDao.findCollectionByNameOrId("evaluaciones_informe"))
    evaluation.set("instancia_id", workflow.getId())
    evaluation.set("inscripcion_id", enrollment.getId())
  }
  evaluation.set("desempeno_general_valor", generalValue)
  evaluation.set("observaciones", observations)
  txDao.saveRecord(evaluation)

  var existingRecords = findByFilter(
    txDao,
    "respuestas_item_informe",
    "evaluacion_informe_id = {:evalId}",
    "",
    { evalId: evaluation.getId() }
  )

  existingRecords.forEach((record) => {
    var itemId = record.getString("item_id")
    if (!submittedItemMap[itemId]) {
      txDao.deleteRecord(record)
    }
  })

  normalizedResponses.forEach((entry) => {
    var record = existingRecords.find((candidate) => candidate.getString("item_id") === entry.itemId)
    if (!record) {
      record = new Record(txDao.findCollectionByNameOrId("respuestas_item_informe"))
      record.set("evaluacion_informe_id", evaluation.getId())
      record.set("item_id", entry.itemId)
    }
    record.set("valor_codigo", entry.valorCodigo)
    txDao.saveRecord(record)
  })
}

function reportCompleteness(dao, workflow, template, items) {
  var enrollments = evaluableEnrollmentsForScope(
    dao,
    workflow.getString("curso_id"),
    workflow.getString("ciclo_id"),
    workflow.getString("tipo_informe")
  )
  var pendingStudents = []

  enrollments.forEach((enrollment) => {
    var status = studentEvaluationSnapshot(dao, workflow, template, items, enrollment)
    if (!status.completo) {
      var student = requireRecord(dao, "alumnos", enrollment.getString("alumno_id"))
      pendingStudents.push({
        inscripcionId: enrollment.getId(),
        nombreCompleto: (student.getString("apellidos") + ", " + student.getString("nombres")).trim(),
        itemsPendientes: status.totalItems - status.itemsRespondidos,
        desempenoGeneralPendiente: !status.desempenoGeneralCompleto
      })
    }
  })

  return {
    completa: enrollments.length > 0 && items.length > 0 && pendingStudents.length === 0,
    totalAlumnos: enrollments.length,
    totalItems: items.length,
    alumnosCompletos: enrollments.length - pendingStudents.length,
    pendientes: pendingStudents,
    cursadasPendientes: []
  }
}

function issue(c) {
  noStore(c)
  var body = new DynamicModel({
    cicloId: "",
    tipoInforme: "",
    cursoId: "",
    cursoIds: [],
    materiaId: "",
    docenteNombre: "",
    docenteApellido: ""
  })
  c.bind(body)
  var data = JSON.parse(JSON.stringify(body))
  var dao = $app.dao()

  var cycle = requireRecord(dao, "ciclos_lectivos", stringValue(data.cicloId, 15))
  var tipoInforme = stringValue(data.tipoInforme, 30)
  var needSubject = requiresSpecialSubject(tipoInforme)
  var materiaId = stringValue(data.materiaId, 15)
  var teacherFirstName = stringValue(data.docenteNombre, 120)
  var teacherLastName = stringValue(data.docenteApellido, 120)

  var rawCourseIds = []
  if (Array.isArray(data.cursoIds)) {
    data.cursoIds.forEach((entry) => {
      var id = stringValue(entry, 15)
      if (id && rawCourseIds.indexOf(id) === -1) rawCourseIds.push(id)
    })
  }
  var singleCourseId = stringValue(data.cursoId, 15)
  if (singleCourseId && rawCourseIds.indexOf(singleCourseId) === -1) {
    rawCourseIds.push(singleCourseId)
  }

  if (rawCourseIds.length === 0) {
    throw new BadRequestError("Seleccioná al menos un curso para emitir el enlace.")
  }
  if (!needSubject && rawCourseIds.length > 1) {
    throw new BadRequestError("El informe de primer bimestre admite un único grado por enlace.")
  }
  if (rawCourseIds.length > 15) {
    throw new BadRequestError("Se seleccionaron demasiados cursos para un mismo enlace.")
  }

  var subjectMeta = null
  if (needSubject) {
    if (!materiaId) {
      throw new BadRequestError("La materia especial es obligatoria para este tipo de informe.")
    }
    var subjectRecord = requireSpecialSubject(dao, materiaId)
    subjectMeta = classifySpecialSubject(subjectRecord.getString("nombre"))
  } else if (materiaId) {
    throw new BadRequestError("El informe de primer bimestre abarca el curso completo sin materia especial.")
  }

  var selectedCourses = rawCourseIds.map((cId) => requireRecord(dao, "cursos", cId))
  if (tipoInforme === "PRIMER_BIMESTRE" || tipoInforme === "PRIMER_CUATRIMESTRE") {
    var hasNonPrimary = selectedCourses.some((course) => !isPrimaryCourse(dao, course))
    if (hasNonPrimary) {
      throw new BadRequestError("Este tipo de informe corresponde únicamente a Nivel Primario.")
    }
  } else if (tipoInforme === "CICLO_FINAL") {
    selectedCourses.forEach((course) => {
      if (isPrimaryCourse(dao, course)) return
      if (isKindergartenCourse(dao, course)) {
        if (!subjectMeta || !isKindergartenSpecialSubjectCode(subjectMeta.codigoEspecial)) {
          throw new BadRequestError(
            "En Nivel Inicial el Informe de Ciclo Final corresponde únicamente a Educación Física, Inglés y Música."
          )
        }
        return
      }
      throw new BadRequestError("El curso seleccionado no está habilitado para este tipo de informe.")
    })
  }
  selectedCourses.sort(compareCourses)

  if (!teacherFirstName || !teacherLastName) {
    throw new BadRequestError("El nombre y el apellido de la docente son obligatorios.")
  }

  var response
  $app.dao().runInTransaction((txDao) => {
    var workflows = []
    var workflowIds = []

    selectedCourses.forEach((course) => {
      var template = resolveTemplate(txDao, tipoInforme, course, materiaId)
      if (!template || templateItems(txDao, template.getId()).length === 0) {
        throw new BadRequestError(
          "No existe una plantilla configurada para " + course.getString("nombre") + "."
        )
      }

      var workflow = findWorkflow(txDao, cycle.getId(), tipoInforme, course.getId(), materiaId)
      if (workflow) {
        if (workflow.getString("estado") !== "BORRADOR_DOCENTE") {
          throw new BadRequestError(
            "El informe de " + course.getString("nombre") + " ya se encuentra bajo control directivo."
          )
        }
        workflow.set("plantilla_id", template.getId())
        workflow.set("docente_nombre", teacherFirstName)
        workflow.set("docente_apellido", teacherLastName)
        txDao.saveRecord(workflow)
      } else {
        workflow = new Record(txDao.findCollectionByNameOrId("instancias_informe"))
        workflow.set("ciclo_id", cycle.getId())
        workflow.set("tipo_informe", tipoInforme)
        workflow.set("curso_id", course.getId())
        workflow.set("materia_id", materiaId || "")
        workflow.set("plantilla_id", template.getId())
        workflow.set("estado", "BORRADOR_DOCENTE")
        workflow.set("docente_nombre", teacherFirstName)
        workflow.set("docente_apellido", teacherLastName)
        workflow.set("revision", 0)
        txDao.saveRecord(workflow)
      }
      workflows.push(workflow)
      workflowIds.push(workflow.getId())
    })

    detachInstancesFromTokens(txDao, workflowIds, "")
    var tokenRecord = new Record(txDao.findCollectionByNameOrId("tokens_acceso_informe"))
    var secret = assignSecret(tokenRecord)
    tokenRecord.set("instancia_id", workflows[0].getId())
    tokenRecord.set("instancia_ids", workflowIds)
    txDao.saveRecord(tokenRecord)

    response = {
      instancia: workflowDto(workflows[0]),
      instancias: workflows.map(workflowDto),
      enlace: tokenDto(tokenRecord, workflows, workflows[0]),
      tokenPrefijo: tokenRecord.getString("token_prefijo"),
      secreto: secret
    }
  })

  return c.json(201, response)
}

function rotate(c) {
  noStore(c)
  var body = new DynamicModel({
    docenteNombre: "",
    docenteApellido: ""
  })
  try {
    c.bind(body)
  } catch (_) {}
  var data = JSON.parse(JSON.stringify(body))
  var teacherFirstName = stringValue(data.docenteNombre, 120)
  var teacherLastName = stringValue(data.docenteApellido, 120)

  var response
  $app.dao().runInTransaction((txDao) => {
    var record = requireRecord(txDao, "tokens_acceso_informe", c.pathParam("tokenId"))
    var workflows = requireDraftWorkflows(txDao, record)
    if (teacherFirstName && teacherLastName) {
      workflows.forEach((workflow) => {
        workflow.set("docente_nombre", teacherFirstName)
        workflow.set("docente_apellido", teacherLastName)
        txDao.saveRecord(workflow)
      })
    }
    var wfIds = workflows.map((w) => w.getId())
    detachInstancesFromTokens(txDao, wfIds, record.getId())
    record.set("instancia_id", wfIds[0])
    record.set("instancia_ids", wfIds)
    var secret = assignSecret(record)
    txDao.saveRecord(record)
    response = {
      instancia: workflowDto(workflows[0]),
      instancias: workflows.map(workflowDto),
      enlace: tokenDto(record, workflows, workflows[0]),
      tokenPrefijo: record.getString("token_prefijo"),
      secreto: secret
    }
  })
  return c.json(200, response)
}

function recover(c) {
  noStore(c)
  var dao = $app.dao()
  var record = requireRecord(dao, "tokens_acceso_informe", c.pathParam("tokenId"))
  validateAccessRecord(record)
  var workflows = requireDraftWorkflows(dao, record)
  var cipherText = record.getString("token_cifrado")
  if (!cipherText) {
    throw new BadRequestError("Este enlace debe regenerarse una vez antes de poder copiarlo.")
  }
  var secret = $security.decrypt(cipherText, teacherLinkKey())
  if (typeof secret !== "string" || $security.sha256(secret) !== record.getString("token_hash")) {
    throw new InternalServerError("No se pudo recuperar el enlace docente.")
  }
  return c.json(200, {
    secreto: secret,
    tokenPrefijo: record.getString("token_prefijo"),
    enlace: tokenDto(record, workflows, workflows[0]),
    instancia: workflowDto(workflows[0]),
    instancias: workflows.map(workflowDto)
  })
}

function revoke(c) {
  noStore(c)
  var response
  $app.dao().runInTransaction((txDao) => {
    var record = requireRecord(txDao, "tokens_acceso_informe", c.pathParam("tokenId"))
    var workflows = requireDraftWorkflows(txDao, record)
    txDao.deleteRecord(record)
    response = {
      instancia: workflowDto(workflows[0]),
      instancias: workflows.map(workflowDto),
      eliminado: true
    }
  })
  return c.json(200, response)
}

function context(c) {
  var access = requireAccess(c)
  var dao = $app.dao()
  var resolved = resolveRequestedDraftWorkflow(
    dao,
    access,
    c.queryParam("instanciaId"),
    c.queryParam("cursoId")
  )
  var workflow = resolved.active
  var draftWorkflows = resolved.all
  var cycle = requireRecord(dao, "ciclos_lectivos", workflow.getString("ciclo_id"))
  var course = requireRecord(dao, "cursos", workflow.getString("curso_id"))
  var subject = workflow.getString("materia_id")
    ? requireRecord(dao, "materias", workflow.getString("materia_id"))
    : null
  var template = requireRecord(dao, "plantillas_informe", workflow.getString("plantilla_id"))
  var items = templateItems(dao, template.getId())
  var enrollments = evaluableEnrollmentsForScope(
    dao,
    workflow.getString("curso_id"),
    workflow.getString("ciclo_id"),
    workflow.getString("tipo_informe")
  )

  var students = enrollments.map((enrollment) => {
    var student = requireRecord(dao, "alumnos", enrollment.getString("alumno_id"))
    var status = studentEvaluationSnapshot(dao, workflow, template, items, enrollment)
    return {
      inscripcionId: enrollment.getId(),
      numeroOrden: enrollment.getInt("numero_orden") || null,
      apellidos: student.getString("apellidos"),
      nombres: student.getString("nombres"),
      nombreCompleto: (student.getString("apellidos") + ", " + student.getString("nombres")).trim(),
      completo: status.completo,
      itemsRespondidos: status.itemsRespondidos,
      totalItems: status.totalItems,
      desempenoGeneralCompleto: status.desempenoGeneralCompleto
    }
  })

  var cursosAsignados = draftWorkflows.map((wf) => {
    var wfCourse = requireRecord(dao, "cursos", wf.getString("curso_id"))
    var wfIsInicial = isKindergartenCourse(dao, wfCourse)
    var wfTemplate = requireRecord(dao, "plantillas_informe", wf.getString("plantilla_id"))
    var wfItems = templateItems(dao, wfTemplate.getId())
    var wfCompleteness = reportCompleteness(dao, wf, wfTemplate, wfItems)
    return {
      instanciaId: wf.getId(),
      cursoId: wfCourse.getId(),
      cursoNombre: wfCourse.getString("nombre"),
      grado: courseDisplayGrado(wfCourse, wfIsInicial),
      turno: courseDisplayTurno(wfCourse, wfIsInicial),
      nivel: wfIsInicial ? "INICIAL" : "PRIMARIO",
      orden: courseSortWeight(wfCourse),
      plantillaCodigo: wfTemplate.getString("codigo"),
      totalAlumnos: wfCompleteness.totalAlumnos,
      alumnosCompletos: wfCompleteness.alumnosCompletos,
      completa: wfCompleteness.completa,
      revision: wf.getInt("revision")
    }
  })

  var courseIsInicial = isKindergartenCourse(dao, course)

  return c.json(200, {
    acceso: tokenDto(access, draftWorkflows, workflow),
    instancia: workflowDto(workflow),
    cursosAsignados: cursosAsignados,
    ciclo: {
      id: cycle.getId(),
      nombre: cycle.getString("nombre"),
      ano: cycle.getInt("ano")
    },
    curso: {
      id: course.getId(),
      nombre: course.getString("nombre"),
      grado: courseDisplayGrado(course, courseIsInicial),
      turno: courseDisplayTurno(course, courseIsInicial),
      nivel: courseIsInicial ? "INICIAL" : "PRIMARIO",
      orden: courseSortWeight(course)
    },
    materia: subject
      ? {
          id: subject.getId(),
          nombre: subject.getString("nombre")
        }
      : null,
    plantilla: templateDto(template, course),
    items: items.map(itemDto),
    alumnos: students,
    progreso: {
      totalAlumnos: students.length,
      alumnosCompletos: students.filter((s) => s.completo).length
    },
    cursadasPendientes: []
  })
}

function student(c) {
  var access = requireAccess(c)
  var dao = $app.dao()
  var resolved = requireDraftWorkflowForEnrollment(dao, access, c.pathParam("inscripcionId"))
  var workflow = resolved.workflow
  var enrollment = resolved.enrollment
  var template = requireRecord(dao, "plantillas_informe", workflow.getString("plantilla_id"))
  var items = templateItems(dao, template.getId())
  return c.json(200, studentEvaluationSnapshot(dao, workflow, template, items, enrollment))
}

function saveStudent(c) {
  var access = requireAccess(c)
  var dao = $app.dao()
  var enrollmentId = c.pathParam("inscripcionId")
  requireDraftWorkflowForEnrollment(dao, access, enrollmentId)

  var body = new DynamicModel({
    desempenoGeneralValor: "",
    observaciones: "",
    respuestas: []
  })
  c.bind(body)
  var data = JSON.parse(JSON.stringify(body))

  var response
  $app.dao().runInTransaction((txDao) => {
    var transactionalAccess = validateAccessRecord(
      requireRecord(txDao, "tokens_acceso_informe", access.getId())
    )
    var resolved = requireDraftWorkflowForEnrollment(txDao, transactionalAccess, enrollmentId)
    var workflow = resolved.workflow
    var enrollment = resolved.enrollment
    var template = requireRecord(txDao, "plantillas_informe", workflow.getString("plantilla_id"))
    var items = templateItems(txDao, template.getId())
    saveStudentEvaluation(txDao, workflow, template, items, enrollment, data, false)
    workflow.set("revision", workflow.getInt("revision") + 1)
    txDao.saveRecord(workflow)
    response = studentEvaluationSnapshot(txDao, workflow, template, items, enrollment)
    response.revision = workflow.getInt("revision")
  })

  return c.json(200, response)
}

function submitReport(c) {
  var access = requireAccess(c)
  var body = new DynamicModel({
    instanciaId: "",
    cursoId: ""
  })
  try {
    c.bind(body)
  } catch (_) {}
  var data = JSON.parse(JSON.stringify(body))
  var requestedInstanciaId = stringValue(data.instanciaId, 15) || stringValue(c.queryParam("instanciaId"), 15)
  var requestedCursoId = stringValue(data.cursoId, 15) || stringValue(c.queryParam("cursoId"), 15)

  var status = 200
  var response

  $app.dao().runInTransaction((txDao) => {
    var transactionalAccess = validateAccessRecord(
      requireRecord(txDao, "tokens_acceso_informe", access.getId())
    )
    var resolved = resolveRequestedDraftWorkflow(
      txDao,
      transactionalAccess,
      requestedInstanciaId,
      requestedCursoId
    )
    var workflow = resolved.active
    var draftWorkflows = resolved.all
    var template = requireRecord(txDao, "plantillas_informe", workflow.getString("plantilla_id"))
    var items = templateItems(txDao, template.getId())
    var completeness = reportCompleteness(txDao, workflow, template, items)
    if (!completeness.completa) {
      status = 422
      response = completeness
      return
    }

    var enrollments = evaluableEnrollmentsForScope(
      txDao,
      workflow.getString("curso_id"),
      workflow.getString("ciclo_id"),
      workflow.getString("tipo_informe")
    )
    var approvalCollection = txDao.findCollectionByNameOrId("visados_informe")
    enrollments.forEach((enrollment) => {
      var approval = new Record(approvalCollection)
      approval.set("instancia_id", workflow.getId())
      approval.set("inscripcion_id", enrollment.getId())
      approval.set("estado", "PENDIENTE_REVISION")
      approval.set("revision_contenido", 0)
      approval.set("generacion_visado", 0)
      txDao.saveRecord(approval)
    })

    workflow.set("estado", "CONTROL_DIRECTIVO")
    workflow.set("revision", workflow.getInt("revision") + 1)
    workflow.set("enviado_at", new Date().toISOString())
    workflow.set(
      "enviado_por",
      (workflow.getString("docente_apellido") + ", " + workflow.getString("docente_nombre")).trim()
    )
    txDao.saveRecord(workflow)
    detachInstancesFromTokens(txDao, [workflow.getId()], "")

    var remainingWorkflows = draftWorkflows.filter((w) => w.getId() !== workflow.getId())

    response = {
      instancia: workflowDto(workflow),
      totalAlumnos: completeness.totalAlumnos,
      totalItems: completeness.totalItems,
      cursosRestantes: remainingWorkflows.length,
      siguienteInstanciaId: remainingWorkflows.length > 0 ? remainingWorkflows[0].getId() : null
    }
  })

  return c.json(status, response)
}

function missingReviewEnrollments(dao, workflow, approvals) {
  var included = {}
  approvals.forEach((approval) => {
    included[approval.getString("inscripcion_id")] = true
  })
  return evaluableEnrollmentsForScope(
    dao,
    workflow.getString("curso_id"),
    workflow.getString("ciclo_id"),
    workflow.getString("tipo_informe")
  ).filter((enrollment) => !included[enrollment.getId()])
}

function reportDocumentPreparation(student, workflow) {
  var issues = []
  var hasText = (value) => typeof value === "string" && value.trim() !== "" && !/^-+$/.test(value.trim())
  if (!hasText(student.getString("apellidos"))) {
    issues.push({
      campo: "alumno.apellidos",
      mensaje: "Completar el apellido del alumno en su ficha.",
      origen: "alumno"
    })
  }
  if (!hasText(student.getString("nombres"))) {
    issues.push({
      campo: "alumno.nombres",
      mensaje: "Completar el nombre del alumno en su ficha.",
      origen: "alumno"
    })
  }
  if (!hasText(workflow.getString("docente_nombre"))) {
    issues.push({
      campo: "docente.nombre",
      mensaje: "Completar el nombre de la docente en el informe.",
      origen: "docente"
    })
  }
  if (!hasText(workflow.getString("docente_apellido"))) {
    issues.push({
      campo: "docente.apellido",
      mensaje: "Completar el apellido de la docente en el informe.",
      origen: "docente"
    })
  }
  return {
    completa: issues.length === 0,
    alumnoId: student.getId(),
    faltantes: issues
  }
}

function evaluateReportPdfEligibility(approval, student, workflow) {
  var reasons = []
  if (!approval) {
    reasons.push("El alumno no se encuentra incorporado en la entrega del informe.")
  } else if (approval.getString("estado") !== "VISADO") {
    reasons.push("Falta visar el informe del alumno.")
  } else if (
    approval.getInt("revision_contenido") !== approval.getInt("revision_visada") ||
    approval.getInt("generacion_visado") < 1
  ) {
    reasons.push("Debe revisarse nuevamente el visado del informe.")
  }
  var prep = reportDocumentPreparation(student, workflow)
  return {
    elegiblePorVisado: reasons.length === 0,
    elegibleParaPdf: reasons.length === 0 && prep.completa,
    motivos: reasons
  }
}

function staffStages(c) {
  noStore(c)
  var response
  $app.dao().runInTransaction((txDao) => {
    var cycle = requireRecord(txDao, "ciclos_lectivos", c.pathParam("cicloId"))
    var cycleId = cycle.getId()
    var tipoInforme = stringValue(c.pathParam("tipoInforme"), 30)
    var needSubject = requiresSpecialSubject(tipoInforme)
    var cutoff = cutoffTermForReportType(tipoInforme)

    var allCourses = findByFilter(txDao, "cursos", "id != ''", "orden,nombre", {})
    var courseById = {}
    allCourses.forEach((course) => {
      courseById[course.getId()] = course
    })

    var allLevels = findByFilter(txDao, "niveles", "id != ''", "", {})
    var levelById = {}
    allLevels.forEach((level) => {
      levelById[level.getId()] = level
    })

    var isPrimaryCourseCached = function (course) {
      return isPrimaryCourse(txDao, course, levelById)
    }

    var isKindergartenCourseCached = function (course) {
      return isKindergartenCourse(txDao, course, levelById)
    }

    var courses = allCourses
    if (tipoInforme === "PRIMER_BIMESTRE" || tipoInforme === "PRIMER_CUATRIMESTRE") {
      courses = courses.filter(isPrimaryCourseCached)
    } else if (tipoInforme === "CICLO_FINAL") {
      courses = courses.filter((course) => isPrimaryCourseCached(course) || isKindergartenCourseCached(course))
    }
    courses.sort(compareCourses)

    var specialSubjects = listSpecialSubjects(txDao)
    var specialSubjectById = {}
    specialSubjects.forEach((subj) => {
      specialSubjectById[subj.id] = subj
    })

    var allWorkflows = findByFilter(txDao, "instancias_informe", "id != ''", "", {})
    var workflowById = {}
    var workflowByScope = {}
    allWorkflows.forEach((wf) => {
      workflowById[wf.getId()] = wf
      if (wf.getString("ciclo_id") === cycleId && wf.getString("tipo_informe") === tipoInforme) {
        var scopeKey = wf.getString("curso_id") + ":" + (wf.getString("materia_id") || "")
        workflowByScope[scopeKey] = wf
      }
    })

    var allTokens = findByFilter(txDao, "tokens_acceso_informe", "id != ''", "", {})
    var tokenDtoByInstanciaId = {}
    allTokens.forEach((tokenRecord) => {
      var ids = tokenInstanceIds(tokenRecord)
      var wfList = []
      ids.forEach((id) => {
        var wf = workflowById[id]
        if (wf && wf.getString("estado") === "BORRADOR_DOCENTE") {
          wfList.push(wf)
        }
      })
      if (wfList.length === 0) return
      wfList.sort((a, b) => {
        var courseA = courseById[a.getString("curso_id")]
        var courseB = courseById[b.getString("curso_id")]
        var courseDiff = compareCourses(courseA, courseB)
        if (courseDiff !== 0) return courseDiff
        return a.getId().localeCompare(b.getId())
      })
      wfList.forEach((wf) => {
        tokenDtoByInstanciaId[wf.getId()] = tokenDto(tokenRecord, wfList, wf)
      })
    })

    var allTemplates = findByFilter(txDao, "plantillas_informe", "id != ''", "codigo", {})
    var fallbackStandardTemplate = null
    allTemplates.forEach((tmpl) => {
      if (!fallbackStandardTemplate && tmpl.getString("codigo") === "CONDUCTA_ESTANDAR_26") {
        fallbackStandardTemplate = tmpl
      }
    })

    var allTemplateItems = findByFilter(txDao, "items_plantilla_informe", "id != ''", "orden_visual,id", {})
    var itemsByTemplateId = {}
    allTemplateItems.forEach((item) => {
      var tmplId = item.getString("plantilla_id")
      if (!itemsByTemplateId[tmplId]) {
        itemsByTemplateId[tmplId] = []
      }
      itemsByTemplateId[tmplId].push(item)
    })

    var templateMetaCache = {}
    var getTemplateMeta = function (template, course) {
      var cycleBand = courseGradeNumber(course) >= 4 ? "2" : "1"
      var cacheKey = template.getId() + ":" + cycleBand
      if (!templateMetaCache[cacheKey]) {
        var tDto = templateDto(template, course)
        templateMetaCache[cacheKey] = {
          validItemScale: allowedScaleCodesMap(tDto.escalaItems),
          requiereDesempenoGeneral: tDto.requiereDesempenoGeneral,
          validGeneralScale: allowedScaleCodesMap(tDto.escalaDesempenoGeneral)
        }
      }
      return templateMetaCache[cacheKey]
    }

    var resolveTemplateCached = function (tipo, course, materiaId) {
      var isInicial = isKindergartenCourseCached(course)
      if (tipo === "CICLO_FINAL") {
        if (!materiaId) return null
        if (isInicial) {
          var subj = specialSubjectById[materiaId]
          if (!subj || !isKindergartenSpecialSubjectCode(subj.codigoEspecial)) {
            return null
          }
          var inicialCandidates = allTemplates.filter((tmpl) =>
            tmpl.getString("tipo_informe") === "CICLO_FINAL" &&
            tmpl.getString("materia_id") === materiaId &&
            tmpl.getInt("grado_desde") === 0 &&
            tmpl.getInt("grado_hasta") === 0
          )
          return inicialCandidates.length > 0 ? inicialCandidates[0] : null
        }
        var grade = courseGradeNumber(course)
        if (grade === 0) return null
        var candidates = allTemplates.filter((tmpl) =>
          tmpl.getString("tipo_informe") === "CICLO_FINAL" &&
          tmpl.getString("materia_id") === materiaId &&
          tmpl.getInt("grado_desde") >= 1 &&
          tmpl.getInt("grado_desde") <= grade &&
          tmpl.getInt("grado_hasta") >= grade
        )
        if (candidates.length === 0) return null
        candidates.sort((a, b) => {
          var spanA = a.getInt("grado_hasta") - a.getInt("grado_desde")
          var spanB = b.getInt("grado_hasta") - b.getInt("grado_desde")
          if (spanA !== spanB) return spanA - spanB
          return a.getString("codigo").localeCompare(b.getString("codigo"))
        })
        return candidates[0]
      }
      if (isInicial) return null
      var nonFinalGrade = courseGradeNumber(course)
      if (nonFinalGrade === 0) return null
      var matches = allTemplates.filter((tmpl) =>
        tmpl.getString("tipo_informe") === tipo &&
        tmpl.getInt("grado_desde") >= 1 &&
        tmpl.getInt("grado_desde") <= nonFinalGrade &&
        tmpl.getInt("grado_hasta") >= nonFinalGrade
      )
      return matches.length > 0 ? matches[0] : fallbackStandardTemplate
    }

    var cycleEnrollments = findByFilter(
      txDao,
      "inscripciones",
      "ciclo_id = {:cycleId}",
      "numero_orden",
      { cycleId: cycleId }
    )
    var rosterOverrideMap = reportRosterOverridesForCycle(txDao, cycleId, tipoInforme)

    var evaluableByCourseId = {}
    var evaluableIdsByCourseId = {}
    var totalInscripcionesByCourseId = {}
    var manualOverridesByCourseId = {}
    cycleEnrollments.forEach((enrollment) => {
      var cId = enrollment.getString("curso_id")
      if (!evaluableByCourseId[cId]) {
        evaluableByCourseId[cId] = []
        evaluableIdsByCourseId[cId] = []
        totalInscripcionesByCourseId[cId] = 0
        manualOverridesByCourseId[cId] = 0
      }
      totalInscripcionesByCourseId[cId] += 1
      if (Object.prototype.hasOwnProperty.call(rosterOverrideMap, enrollment.getId())) {
        if (Boolean(rosterOverrideMap[enrollment.getId()]) !== defaultReportEvaluable(enrollment)) {
          manualOverridesByCourseId[cId] += 1
        }
      }
      if (enrollmentParticipatesInReport(enrollment, rosterOverrideMap)) {
        evaluableByCourseId[cId].push(enrollment)
        evaluableIdsByCourseId[cId].push(enrollment.getId())
      }
    })

    var evalRows = arrayOf(new DynamicModel({
      evaluacion_id: "",
      instancia_id: "",
      inscripcion_id: "",
      desempeno_general_valor: ""
    }))
    txDao.db().newQuery(
      "SELECT ev.id AS evaluacion_id, ev.instancia_id AS instancia_id, ev.inscripcion_id AS inscripcion_id, " +
      "COALESCE(ev.desempeno_general_valor, '') AS desempeno_general_valor " +
      "FROM evaluaciones_informe ev " +
      "INNER JOIN instancias_informe inst ON inst.id = ev.instancia_id " +
      "WHERE inst.ciclo_id = {:cycleId} AND inst.tipo_informe = {:tipoInforme}"
    ).bind({ cycleId: cycleId, tipoInforme: tipoInforme }).all(evalRows)
    var evalByScope = {}
    evalRows.forEach((row) => {
      evalByScope[row.instancia_id + ":" + row.inscripcion_id] = row
    })

    var responseCountRows = arrayOf(new DynamicModel({
      evaluacion_id: "",
      plantilla_id: "",
      valor_codigo: "",
      total: 0
    }))
    txDao.db().newQuery(
      "SELECT r.evaluacion_informe_id AS evaluacion_id, it.plantilla_id AS plantilla_id, " +
      "r.valor_codigo AS valor_codigo, COUNT(*) AS total " +
      "FROM respuestas_item_informe r " +
      "INNER JOIN evaluaciones_informe ev ON ev.id = r.evaluacion_informe_id " +
      "INNER JOIN instancias_informe inst ON inst.id = ev.instancia_id " +
      "INNER JOIN items_plantilla_informe it ON it.id = r.item_id " +
      "WHERE inst.ciclo_id = {:cycleId} AND inst.tipo_informe = {:tipoInforme} " +
      "AND COALESCE(r.valor_codigo, '') != '' " +
      "GROUP BY r.evaluacion_informe_id, it.plantilla_id, r.valor_codigo"
    ).bind({ cycleId: cycleId, tipoInforme: tipoInforme }).all(responseCountRows)
    var responseCountsByEvalId = {}
    responseCountRows.forEach((row) => {
      if (!responseCountsByEvalId[row.evaluacion_id]) {
        responseCountsByEvalId[row.evaluacion_id] = []
      }
      responseCountsByEvalId[row.evaluacion_id].push({
        plantillaId: row.plantilla_id,
        valorCodigo: row.valor_codigo,
        total: Number(row.total) || 0
      })
    })

    var approvalRows = arrayOf(new DynamicModel({
      instancia_id: "",
      inscripcion_id: "",
      estado: ""
    }))
    txDao.db().newQuery(
      "SELECT v.instancia_id AS instancia_id, v.inscripcion_id AS inscripcion_id, COALESCE(v.estado, '') AS estado " +
      "FROM visados_informe v " +
      "INNER JOIN instancias_informe inst ON inst.id = v.instancia_id " +
      "WHERE inst.ciclo_id = {:cycleId} AND inst.tipo_informe = {:tipoInforme}"
    ).bind({ cycleId: cycleId, tipoInforme: tipoInforme }).all(approvalRows)
    var approvalStatsByInstanciaId = {}
    approvalRows.forEach((row) => {
      if (!approvalStatsByInstanciaId[row.instancia_id]) {
        approvalStatsByInstanciaId[row.instancia_id] = {
          totalInformes: 0,
          visados: 0,
          includedMap: {}
        }
      }
      var stats = approvalStatsByInstanciaId[row.instancia_id]
      stats.totalInformes += 1
      if (row.estado === "VISADO") {
        stats.visados += 1
      }
      stats.includedMap[row.inscripcion_id] = true
    })

    var scopes = []
    courses.forEach((course) => {
      var courseIsInicial = isKindergartenCourseCached(course)
      if (needSubject) {
        specialSubjects.forEach((subj) => {
          if (courseIsInicial && !isKindergartenSpecialSubjectCode(subj.codigoEspecial)) {
            return
          }
          scopes.push({ course: course, subjectId: subj.id, subjectName: subj.nombre })
        })
      } else {
        scopes.push({ course: course, subjectId: "", subjectName: null })
      }
    })

    var cells = scopes.map((scope) => {
      var course = scope.course
      var courseId = course.getId()
      var materiaId = scope.subjectId
      var template = resolveTemplateCached(tipoInforme, course, materiaId)
      var templateId = template ? template.getId() : null
      var items = templateId ? (itemsByTemplateId[templateId] || []) : []
      var workflow = workflowByScope[courseId + ":" + (materiaId || "")] || null
      var linkDto = workflow ? tokenDtoByInstanciaId[workflow.getId()] || null : null

      var evaluable = evaluableByCourseId[courseId] || []
      var evaluableIds = evaluableIdsByCourseId[courseId] || []
      var totalInscripcionesCurso = totalInscripcionesByCourseId[courseId] || 0
      var ajustesNominaManuales = manualOverridesByCourseId[courseId] || 0
      var stage = "PENDIENTE_CONFIGURACION"
      var totalInformes = 0
      var approvedCount = 0
      var completeStudentsCount = 0

      if (workflow && template && items.length > 0) {
        var tMeta = getTemplateMeta(template, course)
        var workflowId = workflow.getId()
        evaluable.forEach((enrollment) => {
          var ev = evalByScope[workflowId + ":" + enrollment.getId()]
          if (!ev) return
          var generalValid =
            !tMeta.requiereDesempenoGeneral ||
            Boolean(ev.desempeno_general_valor && tMeta.validGeneralScale[ev.desempeno_general_valor])
          if (!generalValid) return
          var countsForEval = responseCountsByEvalId[ev.evaluacion_id]
          var answeredCount = 0
          if (countsForEval) {
            countsForEval.forEach((entry) => {
              if (entry.plantillaId === templateId && tMeta.validItemScale[entry.valorCodigo]) {
                answeredCount += entry.total
              }
            })
          }
          if (answeredCount >= items.length) {
            completeStudentsCount += 1
          }
        })
      }

      if (!workflow) {
        if (template && items.length > 0) {
          stage = "PENDIENTE_EMISION"
        }
      } else if (workflow.getString("estado") === "BORRADOR_DOCENTE") {
        stage = linkDto ? "CARGA_DOCENTE" : "CARGA_PAUSADA"
      } else {
        var approvalStats = approvalStatsByInstanciaId[workflow.getId()]
        totalInformes = approvalStats ? approvalStats.totalInformes : 0
        approvedCount = approvalStats ? approvalStats.visados : 0
        var hasMissing = totalInformes > 0 && evaluableIds.some((id) => !approvalStats.includedMap[id])
        stage = totalInformes > 0 && approvedCount === totalInformes && !hasMissing
          ? "LISTO_PARA_PDF"
          : "REVISION_DIRECTIVA"
      }

      return {
        cursoId: courseId,
        materiaId: materiaId || null,
        plantillaId: templateId,
        plantillaCodigo: template ? template.getString("codigo") : null,
        totalItems: items.length,
        instanciaId: workflow ? workflow.getId() : null,
        etapa: stage,
        revision: workflow ? workflow.getInt("revision") : null,
        docenteNombre: workflow ? workflow.getString("docente_nombre") : null,
        docenteApellido: workflow ? workflow.getString("docente_apellido") : null,
        enlace: linkDto,
        inscripcionesEvaluables: evaluableIds,
        totalInscripcionesCurso: totalInscripcionesCurso,
        ajustesNominaManuales: ajustesNominaManuales,
        alumnosCompletos: completeStudentsCount,
        totalInformes: totalInformes,
        visados: approvedCount,
        cursadasPendientes: []
      }
    })

    response = {
      ciclo: {
        id: cycleId,
        nombre: cycle.getString("nombre"),
        ano: cycle.getInt("ano")
      },
      tipoInforme: tipoInforme,
      requiereMateriaEspecial: needSubject,
      cursos: courses.map((course) => {
        var courseIsInicial = isKindergartenCourseCached(course)
        return {
          id: course.getId(),
          nombre: course.getString("nombre"),
          grado: courseDisplayGrado(course, courseIsInicial),
          gradoNumero: courseGradeNumber(course),
          turno: courseDisplayTurno(course, courseIsInicial),
          nivel: courseIsInicial ? "INICIAL" : "PRIMARIO",
          orden: courseSortWeight(course)
        }
      }),
      materiasEspeciales: specialSubjects,
      celdas: cells
    }
  })
  return c.json(200, response)
}

function staffReview(c) {
  noStore(c)
  var response
  $app.dao().runInTransaction((txDao) => {
    var workflow = requireStaffWorkflowById(txDao, c.pathParam("instanciaId"))
    var cycle = requireRecord(txDao, "ciclos_lectivos", workflow.getString("ciclo_id"))
    var course = requireRecord(txDao, "cursos", workflow.getString("curso_id"))
    var subject = workflow.getString("materia_id")
      ? requireRecord(txDao, "materias", workflow.getString("materia_id"))
      : null
    var template = requireRecord(txDao, "plantillas_informe", workflow.getString("plantilla_id"))
    var items = templateItems(txDao, template.getId())
    var tDto = templateDto(template, course)
    var generalScaleMap = allowedScaleCodesMap(tDto.escalaDesempenoGeneral)
    var approvals = findByFilter(
      txDao,
      "visados_informe",
      "instancia_id = {:instanciaId}",
      "created",
      { instanciaId: workflow.getId() }
    )
    var missingEnrollments = missingReviewEnrollments(txDao, workflow, approvals)
    var approvedCount = 0
    var insightEntries = []

    var students = approvals.map((approval) => {
      if (approval.getString("estado") === "VISADO") approvedCount += 1
      var enrollment = requireRecord(txDao, "inscripciones", approval.getString("inscripcion_id"))
      var studentRecord = requireRecord(txDao, "alumnos", enrollment.getString("alumno_id"))
      var evalSnapshot = studentEvaluationSnapshot(txDao, workflow, template, items, enrollment)
      var generalCode = evalSnapshot.evaluacion.desempenoGeneralValor || ""
      var generalEntry = generalCode ? generalScaleMap[generalCode] : null
      insightEntries.push({
        key: enrollment.getId(),
        desempenoGeneralValor: generalCode,
        respuestas: evalSnapshot.evaluacion.respuestas
      })
      return Object.assign(approvalDto(approval), {
        nombreCompleto: (studentRecord.getString("apellidos") + ", " + studentRecord.getString("nombres")).trim(),
        apellidos: studentRecord.getString("apellidos"),
        nombres: studentRecord.getString("nombres"),
        numeroOrden: enrollment.getInt("numero_orden") || null,
        completo: evalSnapshot.completo,
        itemsRespondidos: evalSnapshot.itemsRespondidos,
        totalItems: evalSnapshot.totalItems,
        desempenoGeneralValor: evalSnapshot.evaluacion.desempenoGeneralValor,
        desempenoGeneralEtiqueta: generalEntry ? generalEntry.etiqueta : null,
        elegibilidadPdf: evaluateReportPdfEligibility(approval, studentRecord, workflow),
        preparacionDocumental: reportDocumentPreparation(studentRecord, workflow)
      })
    })

    var courseInsights = computeCourseReviewInsights(
      template.getString("codigo"),
      template.getBool("requiere_desempeno_general"),
      items,
      insightEntries
    )

    students.forEach((student) => {
      var insight = courseInsights.byKey[student.inscripcionId] || {
        semaforo: { verde: 0, amarillo: 0, rojo: 0, neutro: 0 },
        disonancias: [],
        itemsAisladosIds: []
      }
      student.semaforo = insight.semaforo
      student.disonancias = insight.disonancias
      student.itemsAisladosIds = insight.itemsAisladosIds
    })

    students.sort((a, b) => {
      if (a.numeroOrden !== null && b.numeroOrden !== null && a.numeroOrden !== b.numeroOrden) {
        return a.numeroOrden - b.numeroOrden
      }
      return a.nombreCompleto.localeCompare(b.nombreCompleto)
    })

    var approvedIdsMap = {}
    approvals.forEach((approval) => {
      approvedIdsMap[approval.getString("inscripcion_id")] = true
    })
    var missingIdsMap = {}
    missingEnrollments.forEach((enrollment) => {
      missingIdsMap[enrollment.getId()] = true
    })
    var allCourseEnrollments = courseEnrollments(
      txDao,
      workflow.getString("curso_id"),
      workflow.getString("ciclo_id")
    )
    var excludedStudents = allCourseEnrollments
      .filter((enrollment) => !approvedIdsMap[enrollment.getId()] && !missingIdsMap[enrollment.getId()])
      .map((enrollment) => {
        var studentRecord = requireRecord(txDao, "alumnos", enrollment.getString("alumno_id"))
        return {
          inscripcionId: enrollment.getId(),
          alumnoId: studentRecord.getId(),
          numeroOrden: enrollment.getInt("numero_orden") || null,
          apellidos: studentRecord.getString("apellidos"),
          nombres: studentRecord.getString("nombres"),
          nombreCompleto: (studentRecord.getString("apellidos") + ", " + studentRecord.getString("nombres")).trim(),
          estadoAdministrativo: enrollment.getString("estado") || "Regular"
        }
      })
    excludedStudents.sort((a, b) => {
      if (a.numeroOrden !== null && b.numeroOrden !== null && a.numeroOrden !== b.numeroOrden) {
        return a.numeroOrden - b.numeroOrden
      }
      return a.nombreCompleto.localeCompare(b.nombreCompleto)
    })

    var reviewCourseIsInicial = isKindergartenCourse(txDao, course)

    response = {
      instancia: workflowDto(workflow),
      ciclo: {
        id: cycle.getId(),
        nombre: cycle.getString("nombre"),
        ano: cycle.getInt("ano")
      },
      curso: {
        id: course.getId(),
        nombre: course.getString("nombre"),
        grado: courseDisplayGrado(course, reviewCourseIsInicial),
        turno: courseDisplayTurno(course, reviewCourseIsInicial),
        nivel: reviewCourseIsInicial ? "INICIAL" : "PRIMARIO"
      },
      materia: subject
        ? {
            id: subject.getId(),
            nombre: subject.getString("nombre")
          }
        : null,
      plantilla: tDto,
      items: items.map(itemDto),
      etapa:
        approvals.length > 0 && approvedCount === approvals.length && missingEnrollments.length === 0
          ? "LISTO_PARA_PDF"
          : "REVISION_DIRECTIVA",
      totalInformes: approvals.length,
      visados: approvedCount,
      alumnosSinIncorporar: missingEnrollments.length,
      inscripcionesEvaluables: evaluableEnrollmentsForScope(
        txDao,
        workflow.getString("curso_id"),
        workflow.getString("ciclo_id"),
        workflow.getString("tipo_informe")
      ).map((enrollment) => enrollment.getId()),
      resumenCurso: courseInsights.resumenCurso,
      informes: students,
      alumnosExcluidos: excludedStudents
    }
  })
  return c.json(200, response)
}

function synchronizeReviewEnrollments(c) {
  noStore(c)
  var body = new DynamicModel({ expectedRevision: -1 })
  c.bind(body)
  var expectedRevision = Number(body.expectedRevision)
  if (!isFinite(expectedRevision) || expectedRevision < 0 || Math.floor(expectedRevision) !== expectedRevision) {
    throw new BadRequestError("La revisión esperada no es válida.")
  }
  var result
  var conflictRevision = null
  $app.dao().runInTransaction((txDao) => {
    var workflow = requireStaffWorkflowById(txDao, c.pathParam("instanciaId"))
    if (workflow.getInt("revision") !== expectedRevision) {
      conflictRevision = workflow.getInt("revision")
      return
    }
    var approvals = findByFilter(
      txDao,
      "visados_informe",
      "instancia_id = {:instanciaId}",
      "",
      { instanciaId: workflow.getId() }
    )
    var missing = missingReviewEnrollments(txDao, workflow, approvals)
    var collection = txDao.findCollectionByNameOrId("visados_informe")
    missing.forEach((enrollment) => {
      var approval = new Record(collection)
      approval.set("instancia_id", workflow.getId())
      approval.set("inscripcion_id", enrollment.getId())
      approval.set("estado", "PENDIENTE_REVISION")
      approval.set("revision_contenido", 0)
      approval.set("generacion_visado", 0)
      txDao.saveRecord(approval)
    })
    if (missing.length > 0) {
      workflow.set("revision", workflow.getInt("revision") + 1)
      txDao.saveRecord(workflow)
    }
    result = {
      instancia: workflowDto(workflow),
      incorporados: missing.length
    }
  })
  if (conflictRevision !== null) {
    return c.json(409, {
      message: "El informe cambió desde la última lectura.",
      currentRevision: conflictRevision
    })
  }
  return c.json(200, result)
}

function updateTeacherName(c) {
  noStore(c)
  var body = new DynamicModel({
    docenteNombre: "",
    docenteApellido: "",
    expectedRevision: -1
  })
  c.bind(body)
  var data = JSON.parse(JSON.stringify(body))
  var teacherFirstName = stringValue(data.docenteNombre, 120)
  var teacherLastName = stringValue(data.docenteApellido, 120)
  if (!teacherFirstName || !teacherLastName) {
    throw new BadRequestError("El nombre y el apellido de la docente son obligatorios.")
  }

  var expectedRevision = Number(data.expectedRevision)
  var checkRevision = isFinite(expectedRevision) && expectedRevision >= 0 && Math.floor(expectedRevision) === expectedRevision

  var response
  var conflictRevision = null
  $app.dao().runInTransaction((txDao) => {
    var workflow = requireRecord(txDao, "instancias_informe", c.pathParam("instanciaId"))
    if (checkRevision && workflow.getInt("revision") !== expectedRevision) {
      conflictRevision = workflow.getInt("revision")
      return
    }
    workflow.set("docente_nombre", teacherFirstName)
    workflow.set("docente_apellido", teacherLastName)
    workflow.set("revision", workflow.getInt("revision") + 1)
    txDao.saveRecord(workflow)
    response = {
      instancia: workflowDto(workflow)
    }
  })

  if (conflictRevision !== null) {
    return c.json(409, {
      message: "El informe fue modificado por otra sesión.",
      currentRevision: conflictRevision
    })
  }
  return c.json(200, response)
}

function requireReportApproval(dao, workflow, enrollmentId) {
  var approval = findFirstByFilter(
    dao,
    "visados_informe",
    "instancia_id = {:instanciaId} && inscripcion_id = {:inscripcionId}",
    { instanciaId: workflow.getId(), inscripcionId: enrollmentId }
  )
  if (!approval) {
    throw new ForbiddenError("El alumno no pertenece a la entrega de este informe.")
  }
  return approval
}

function staffStudent(c) {
  noStore(c)
  var response
  $app.dao().runInTransaction((txDao) => {
    var workflow = requireStaffWorkflowById(txDao, c.pathParam("instanciaId"))
    var enrollment = requireEnrollmentForWorkflow(txDao, workflow, c.pathParam("inscripcionId"))
    var approval = requireReportApproval(txDao, workflow, enrollment.getId())
    var template = requireRecord(txDao, "plantillas_informe", workflow.getString("plantilla_id"))
    var items = templateItems(txDao, template.getId())
    response = studentEvaluationSnapshot(txDao, workflow, template, items, enrollment)
    response.visado = approvalDto(approval)
    response.revision = workflow.getInt("revision")
  })
  return c.json(200, response)
}

function saveStaffStudent(c) {
  noStore(c)
  var body = new DynamicModel({
    expectedRevision: -1,
    desempenoGeneralValor: "",
    observaciones: "",
    respuestas: []
  })
  c.bind(body)
  var data = JSON.parse(JSON.stringify(body))
  var expectedRevision = Number(data.expectedRevision)
  if (!isFinite(expectedRevision) || expectedRevision < 0 || Math.floor(expectedRevision) !== expectedRevision) {
    throw new BadRequestError("La revisión esperada del informe no es válida.")
  }

  var response
  var conflictRevision = null
  $app.dao().runInTransaction((txDao) => {
    var workflow = requireStaffWorkflowById(txDao, c.pathParam("instanciaId"))
    var enrollment = requireEnrollmentForWorkflow(txDao, workflow, c.pathParam("inscripcionId"))
    var approval = requireReportApproval(txDao, workflow, enrollment.getId())
    if (workflow.getInt("revision") !== expectedRevision) {
      conflictRevision = workflow.getInt("revision")
      return
    }
    var template = requireRecord(txDao, "plantillas_informe", workflow.getString("plantilla_id"))
    var items = templateItems(txDao, template.getId())
    saveStudentEvaluation(txDao, workflow, template, items, enrollment, data, true)

    approval.set("generacion_visado", approval.getInt("generacion_visado") + 1)
    approval.set("revision_contenido", approval.getInt("revision_contenido") + 1)
    approval.set("estado", "PENDIENTE_REVISION")
    approval.set("revision_visada", null)
    approval.set("visado_at", "")
    approval.set("visado_por", "")
    txDao.saveRecord(approval)

    workflow.set("revision", workflow.getInt("revision") + 1)
    txDao.saveRecord(workflow)

    var updated = studentEvaluationSnapshot(txDao, workflow, template, items, enrollment)
    response = {
      instancia: workflowDto(workflow),
      visado: approvalDto(approval),
      evaluacion: updated.evaluacion
    }
  })

  if (conflictRevision !== null) {
    return c.json(409, {
      message: "El informe fue modificado por otra sesión.",
      currentRevision: conflictRevision
    })
  }
  return c.json(200, response)
}

function changeApproval(c, approve) {
  noStore(c)
  var body = new DynamicModel({
    expectedRevision: -1,
    expectedContentRevision: -1
  })
  c.bind(body)
  var data = JSON.parse(JSON.stringify(body))
  var expectedRevision = Number(data.expectedRevision)
  var expectedContentRevision = Number(data.expectedContentRevision)
  if (
    !isFinite(expectedRevision) ||
    expectedRevision < 0 ||
    Math.floor(expectedRevision) !== expectedRevision ||
    !isFinite(expectedContentRevision) ||
    expectedContentRevision < 0 ||
    Math.floor(expectedContentRevision) !== expectedContentRevision
  ) {
    throw new BadRequestError("La revisión esperada no es válida.")
  }

  var response
  var conflictRevision = null
  $app.dao().runInTransaction((txDao) => {
    var workflow = requireStaffWorkflowById(txDao, c.pathParam("instanciaId"))
    var enrollment = requireEnrollmentForWorkflow(txDao, workflow, c.pathParam("inscripcionId"))
    var approval = requireReportApproval(txDao, workflow, enrollment.getId())

    if (
      workflow.getInt("revision") !== expectedRevision ||
      approval.getInt("revision_contenido") !== expectedContentRevision
    ) {
      conflictRevision = workflow.getInt("revision")
      return
    }

    if (
      (approve && approval.getString("estado") === "VISADO") ||
      (!approve && approval.getString("estado") === "PENDIENTE_REVISION")
    ) {
      response = {
        instancia: workflowDto(workflow),
        visado: approvalDto(approval)
      }
      return
    }

    var template = requireRecord(txDao, "plantillas_informe", workflow.getString("plantilla_id"))
    var items = templateItems(txDao, template.getId())
    var evalStatus = studentEvaluationSnapshot(txDao, workflow, template, items, enrollment)

    if (approve && !evalStatus.completo) {
      throw new BadRequestError("El informe del alumno todavía está incompleto.")
    }

    approval.set("generacion_visado", approval.getInt("generacion_visado") + 1)
    if (approve) {
      approval.set("estado", "VISADO")
      approval.set("revision_visada", approval.getInt("revision_contenido"))
      approval.set("visado_at", new Date().toISOString())
      approval.set("visado_por", c.get("authRecord").getId())
    } else {
      approval.set("estado", "PENDIENTE_REVISION")
      approval.set("revision_visada", null)
      approval.set("visado_at", "")
      approval.set("visado_por", "")
    }
    txDao.saveRecord(approval)

    workflow.set("revision", workflow.getInt("revision") + 1)
    txDao.saveRecord(workflow)

    response = {
      instancia: workflowDto(workflow),
      visado: approvalDto(approval)
    }
  })

  if (conflictRevision !== null) {
    return c.json(409, {
      message: "El informe cambió desde la última lectura.",
      currentRevision: conflictRevision
    })
  }
  return c.json(200, response)
}

function approveStudent(c) {
  return changeApproval(c, true)
}

function revokeStudentApproval(c) {
  return changeApproval(c, false)
}

function reportFilenameLabel(tipoInforme, subjectMeta) {
  var prefix = tipoInforme === "CICLO_FINAL"
    ? "INFORME FINAL"
    : tipoInforme === "PRIMER_CUATRIMESTRE"
      ? "INFORME 1 CUATRIMESTRE"
      : "INFORME 1 BIMESTRE"
  if (subjectMeta && subjectMeta.etiquetaPdf) {
    return prefix + " - " + subjectMeta.etiquetaPdf.toUpperCase()
  }
  return prefix
}

function buildReportDocumentSnapshot(dao, instanciaId, inscripcionId) {
  var workflow = requireStaffWorkflowById(dao, instanciaId)
  var enrollment = requireEnrollmentForWorkflow(dao, workflow, inscripcionId)
  var approval = requireReportApproval(dao, workflow, enrollment.getId())
  var cycle = requireRecord(dao, "ciclos_lectivos", workflow.getString("ciclo_id"))
  var course = requireRecord(dao, "cursos", workflow.getString("curso_id"))
  var subject = workflow.getString("materia_id")
    ? requireRecord(dao, "materias", workflow.getString("materia_id"))
    : null
  var subjectMeta = subject ? classifySpecialSubject(subject.getString("nombre")) : null
  var studentRecord = requireRecord(dao, "alumnos", enrollment.getString("alumno_id"))
  var template = requireRecord(dao, "plantillas_informe", workflow.getString("plantilla_id"))
  var items = templateItems(dao, template.getId())
  var evalSnapshot = studentEvaluationSnapshot(dao, workflow, template, items, enrollment)
  var eligibility = evaluateReportPdfEligibility(approval, studentRecord, workflow)
  var preparation = reportDocumentPreparation(studentRecord, workflow)

  if (!eligibility.elegibleParaPdf || !evalSnapshot.completo) {
    var reasons = [].concat(eligibility.motivos)
    if (!evalSnapshot.completo) {
      reasons.push("El informe del alumno tiene ítems o desempeño general pendientes.")
    }
    preparation.faltantes.forEach((f) => reasons.push(f.mensaje))
    return {
      status: 422,
      body: {
        message: reasons.join(" ") || "El informe no está listo para emitir su PDF.",
        elegibilidadPdf: eligibility,
        preparacionDocumental: preparation
      }
    }
  }

  var tDto = templateDto(template, course)
  var generalScaleMap = allowedScaleCodesMap(tDto.escalaDesempenoGeneral)
  var generalCode = evalSnapshot.evaluacion.desempenoGeneralValor || ""
  var generalEntry = generalCode ? generalScaleMap[generalCode] : null

  var snapshotCourseIsInicial = isKindergartenCourse(dao, course)

  var datos = {
    instanciaId: workflow.getId(),
    inscripcionId: enrollment.getId(),
    tipoInforme: workflow.getString("tipo_informe"),
    ciclo: {
      id: cycle.getId(),
      nombre: cycle.getString("nombre"),
      ano: cycle.getInt("ano")
    },
    curso: {
      id: course.getId(),
      nombre: course.getString("nombre"),
      grado: courseDisplayGrado(course, snapshotCourseIsInicial),
      gradoNumero: courseGradeNumber(course),
      turno: courseDisplayTurno(course, snapshotCourseIsInicial),
      nivel: snapshotCourseIsInicial ? "INICIAL" : "PRIMARIO"
    },
    materia: subject
      ? {
          id: subject.getId(),
          nombre: subject.getString("nombre"),
          codigoEspecial: subjectMeta ? subjectMeta.codigoEspecial : null,
          etiquetaPdf: subjectMeta ? subjectMeta.etiquetaPdf : subject.getString("nombre")
        }
      : null,
    docente: {
      nombre: workflow.getString("docente_nombre").trim(),
      apellido: workflow.getString("docente_apellido").trim()
    },
    direccion: {
      nombre: "MYRIAM GRACIELA",
      apellido: "ADDUCCI"
    },
    alumno: {
      id: studentRecord.getId(),
      apellidos: studentRecord.getString("apellidos").trim(),
      nombres: studentRecord.getString("nombres").trim(),
      numeroOrden: enrollment.getInt("numero_orden") || null
    },
    plantilla: tDto,
    items: items.map(itemDto),
    evaluacion: {
      desempenoGeneralCodigo: generalCode || null,
      desempenoGeneralEtiqueta: generalEntry ? generalEntry.etiqueta : null,
      observaciones: evalSnapshot.evaluacion.observaciones || "",
      respuestas: evalSnapshot.evaluacion.respuestas
    },
    visado: {
      generacionVisado: approval.getInt("generacion_visado"),
      revisionVisada: approval.getInt("revision_visada"),
      visadoAt: approval.getString("visado_at") || null,
      visadoPor: approval.getString("visado_por") || null
    }
  }

  var huella = $security.sha256(JSON.stringify(datos))
  return {
    status: 200,
    body: {
      huella: huella,
      datos: datos
    }
  }
}

function requireCourseEligibleForReportType(dao, tipoInforme, course) {
  cutoffTermForReportType(tipoInforme)
  if (isPrimaryCourse(dao, course)) return { isInicial: false }
  if (tipoInforme === "CICLO_FINAL" && isKindergartenCourse(dao, course)) {
    return { isInicial: true }
  }
  throw new BadRequestError("Este tipo de informe corresponde únicamente a Nivel Primario.")
}

function courseReportDeliveryAndDraftMap(dao, cycleId, tipoInforme, courseId) {
  var workflows = findByFilter(
    dao,
    "instancias_informe",
    "ciclo_id = {:cycleId} && tipo_informe = {:tipoInforme} && curso_id = {:courseId}",
    "",
    { cycleId: cycleId, tipoInforme: tipoInforme, courseId: courseId }
  )
  var deliveredByEnrollment = {}
  var draftByEnrollment = {}

  workflows.forEach((wf) => {
    var materiaId = wf.getString("materia_id")
    var subjectLabel = "Maestra de grado"
    if (materiaId) {
      var subject = findById(dao, "materias", materiaId)
      if (subject) {
        var meta = classifySpecialSubject(subject.getString("nombre"))
        subjectLabel = meta ? meta.etiquetaPdf : subject.getString("nombre")
      }
    }
    if (wf.getString("estado") === "CONTROL_DIRECTIVO") {
      var approvals = findByFilter(
        dao,
        "visados_informe",
        "instancia_id = {:instanciaId}",
        "",
        { instanciaId: wf.getId() }
      )
      approvals.forEach((approval) => {
        var enrId = approval.getString("inscripcion_id")
        if (!deliveredByEnrollment[enrId]) deliveredByEnrollment[enrId] = []
        if (deliveredByEnrollment[enrId].indexOf(subjectLabel) === -1) {
          deliveredByEnrollment[enrId].push(subjectLabel)
        }
      })
    } else {
      var evaluations = findByFilter(
        dao,
        "evaluaciones_informe",
        "instancia_id = {:instanciaId}",
        "",
        { instanciaId: wf.getId() }
      )
      evaluations.forEach((ev) => {
        var enrId = ev.getString("inscripcion_id")
        var hasData =
          Boolean(ev.getString("desempeno_general_valor")) ||
          Boolean(ev.getString("observaciones")) ||
          findByFilter(dao, "respuestas_item_informe", "evaluacion_informe_id = {:evalId}", "", { evalId: ev.getId() }).length > 0
        if (hasData) {
          draftByEnrollment[enrId] = true
        }
      })
    }
  })

  return {
    workflows: workflows,
    deliveredByEnrollment: deliveredByEnrollment,
    draftByEnrollment: draftByEnrollment
  }
}

function allowedReportTypesForLevel(isInicial) {
  return isInicial ? ["CICLO_FINAL"] : ["PRIMER_BIMESTRE", "PRIMER_CUATRIMESTRE", "CICLO_FINAL"]
}

function getStudentReportParticipation(dao, enrollment, isInicial) {
  var cycleId = enrollment.getString("ciclo_id")
  var courseId = enrollment.getString("curso_id")
  var enrId = enrollment.getId()
  var defaultEval = defaultReportEvaluable(enrollment)
  var types = allowedReportTypesForLevel(isInicial)

  return types.map((tipoInforme) => {
    var statusMaps = courseReportDeliveryAndDraftMap(dao, cycleId, tipoInforme, courseId)
    var deliveredSubjects = statusMaps.deliveredByEnrollment[enrId] || []
    var effectiveEval = isEnrollmentEvaluableForReport(dao, enrollment, tipoInforme)
    return {
      tipoInforme: tipoInforme,
      evaluable: effectiveEval,
      evaluablePorDefecto: defaultEval,
      esAjusteManual: effectiveEval !== defaultEval,
      bloqueadoPorEntrega: deliveredSubjects.length > 0,
      materiasEntregadas: deliveredSubjects,
      tieneBorrador: Boolean(statusMaps.draftByEnrollment[enrId])
    }
  })
}

function applyStudentReportParticipation(txDao, enrollment, isInicial, entries) {
  var allowedTypes = allowedReportTypesForLevel(isInicial)
  var allowedMap = {}
  allowedTypes.forEach((t) => {
    allowedMap[t] = true
  })

  var cycleId = enrollment.getString("ciclo_id")
  var courseId = enrollment.getString("curso_id")
  var enrId = enrollment.getId()
  var defaultEval = defaultReportEvaluable(enrollment)
  var rosterCollection = txDao.findCollectionByNameOrId("nomina_informe_alumno")
  var normalized = []
  var seen = {}

  ;(Array.isArray(entries) ? entries : []).forEach((entry) => {
    if (!entry || typeof entry !== "object") return
    var tipo = stringValue(entry.tipoInforme, 30)
    if (!tipo || seen[tipo]) return
    if (!allowedMap[tipo]) {
      throw new BadRequestError("El tipo de informe " + tipo + " no aplica al nivel de este curso.")
    }
    if (typeof entry.evaluable !== "boolean") {
      throw new BadRequestError("La participación evaluable del informe debe ser booleana.")
    }
    seen[tipo] = true
    normalized.push({ tipoInforme: tipo, evaluable: entry.evaluable })
  })

  for (var i = 0; i < normalized.length; i += 1) {
    var item = normalized[i]
    if (!item.evaluable) {
      var statusMaps = courseReportDeliveryAndDraftMap(txDao, cycleId, item.tipoInforme, courseId)
      var delivered = statusMaps.deliveredByEnrollment[enrId] || []
      if (delivered.length > 0) {
        return {
          conflictMessage:
            "No se puede excluir de " +
            item.tipoInforme +
            " porque el alumno ya figura en la entrega de " +
            delivered.join(", ") +
            "."
        }
      }
    }
  }

  normalized.forEach((item) => {
    var existing = findFirstByFilter(
      txDao,
      "nomina_informe_alumno",
      "inscripcion_id = {:inscripcionId} && tipo_informe = {:tipo}",
      { inscripcionId: enrId, tipo: item.tipoInforme }
    )
    var changed = false
    if (item.evaluable === defaultEval) {
      if (existing) {
        txDao.deleteRecord(existing)
        changed = true
      }
    } else if (existing) {
      if (existing.getBool("evaluable") !== item.evaluable) {
        existing.set("evaluable", item.evaluable)
        txDao.saveRecord(existing)
        changed = true
      }
    } else {
      var created = new Record(rosterCollection)
      created.set("inscripcion_id", enrId)
      created.set("tipo_informe", item.tipoInforme)
      created.set("evaluable", item.evaluable)
      txDao.saveRecord(created)
      changed = true
    }

    if (changed) {
      var workflows = findByFilter(
        txDao,
        "instancias_informe",
        "ciclo_id = {:cycleId} && tipo_informe = {:tipoInforme} && curso_id = {:courseId}",
        "",
        { cycleId: cycleId, tipoInforme: item.tipoInforme, courseId: courseId }
      )
      workflows.forEach((wf) => {
        wf.set("revision", wf.getInt("revision") + 1)
        txDao.saveRecord(wf)
      })
    }
  })

  return { conflictMessage: null }
}

function staffCourseRosterPreview(c) {
  noStore(c)
  var response
  $app.dao().runInTransaction((txDao) => {
    var cycle = requireRecord(txDao, "ciclos_lectivos", c.pathParam("cicloId"))
    var tipoInforme = stringValue(c.pathParam("tipoInforme"), 30)
    var course = requireRecord(txDao, "cursos", c.pathParam("cursoId"))
    var materiaId = stringValue(c.queryParam("materiaId"), 15)
    var enrollments = courseEnrollments(txDao, course.getId(), cycle.getId())
    var overrides = reportRosterOverridesForCourse(txDao, course.getId(), cycle.getId(), tipoInforme)
    var workflow = findWorkflow(txDao, cycle.getId(), tipoInforme, course.getId(), materiaId)
    var template = workflow ? findById(txDao, "plantillas_informe", workflow.getString("plantilla_id")) : null
    var items = template ? templateItems(txDao, template.getId()) : []

    var evaluables = []
    var excluidos = []
    enrollments.forEach((enrollment) => {
      var student = requireRecord(txDao, "alumnos", enrollment.getString("alumno_id"))
      var baseItem = {
        inscripcionId: enrollment.getId(),
        alumnoId: student.getId(),
        numeroOrden: enrollment.getInt("numero_orden") || null,
        nombreCompleto: (student.getString("apellidos") + ", " + student.getString("nombres")).trim(),
        estadoAdministrativo: enrollment.getString("estado") || "Regular"
      }
      if (enrollmentParticipatesInReport(enrollment, overrides)) {
        var completo = null
        if (workflow && template) {
          completo = studentEvaluationSnapshot(txDao, workflow, template, items, enrollment).completo
        }
        evaluables.push({
          inscripcionId: baseItem.inscripcionId,
          alumnoId: baseItem.alumnoId,
          numeroOrden: baseItem.numeroOrden,
          nombreCompleto: baseItem.nombreCompleto,
          estadoAdministrativo: baseItem.estadoAdministrativo,
          completo: completo
        })
      } else {
        excluidos.push(baseItem)
      }
    })

    var byOrderAndName = (a, b) => {
      if (a.numeroOrden !== null && b.numeroOrden !== null && a.numeroOrden !== b.numeroOrden) {
        return a.numeroOrden - b.numeroOrden
      }
      return a.nombreCompleto.localeCompare(b.nombreCompleto)
    }
    evaluables.sort(byOrderAndName)
    excluidos.sort(byOrderAndName)

    response = {
      cursoNombre: course.getString("nombre"),
      totalEvaluables: evaluables.length,
      totalExcluidos: excluidos.length,
      evaluables: evaluables,
      excluidos: excluidos
    }
  })
  return c.json(200, response)
}

function staffSnapshot(c) {
  noStore(c)
  var result
  $app.dao().runInTransaction((txDao) => {
    result = buildReportDocumentSnapshot(
      txDao,
      c.pathParam("instanciaId"),
      c.pathParam("inscripcionId")
    )
  })
  return c.json(result.status, result.body)
}

module.exports = {
  cutoffTermForReportType: cutoffTermForReportType,
  buildReportDocumentSnapshot: buildReportDocumentSnapshot,
  issue: issue,
  issueLink: issue,
  isPrimaryCourse: isPrimaryCourse,
  rotate: rotate,
  recover: recover,
  revoke: revoke,
  context: context,
  student: student,
  saveStudent: saveStudent,
  submitReport: submitReport,
  staffStages: staffStages,
  staffCourseRosterPreview: staffCourseRosterPreview,
  getStudentReportParticipation: getStudentReportParticipation,
  applyStudentReportParticipation: applyStudentReportParticipation,
  staffReview: staffReview,
  synchronizeReviewEnrollments: synchronizeReviewEnrollments,
  updateTeacherName: updateTeacherName,
  staffStudent: staffStudent,
  saveStaffStudent: saveStaffStudent,
  approveStudent: approveStudent,
  revokeStudentApproval: revokeStudentApproval,
  staffSnapshot: staffSnapshot
}

