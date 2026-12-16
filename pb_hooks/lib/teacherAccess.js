function enrollmentScope(enrollment) {
  return {
    estado: enrollment.getString("cursada_estado") || "PENDIENTE",
    desde: enrollment.getInt("bimestre_desde"),
    hasta: enrollment.getInt("bimestre_hasta"),
    revision: enrollment.getInt("revision_cursada")
  }
}

function firstEvaluableTerm(enrollment) {
  return enrollment.getString("cursada_estado") === "CONFIRMADA" ? enrollment.getInt("bimestre_desde") : 1
}

function enrollmentParticipates(enrollment, number) {
  var scope = enrollmentScope(enrollment)
  if (scope.estado === "SIN_CURSADA") return false
  if (scope.estado === "CONFIRMADA") return number >= scope.desde && number <= scope.hasta
  return enrollment.getString("estado") !== "Baja"
}

function courseEnrollments(dao, courseId, cycleId) {
  return findByFilter(dao, "inscripciones", "curso_id = {:courseId} && ciclo_id = {:cycleId}", "numero_orden", { courseId: courseId, cycleId: cycleId })
}

function pendingEnrollmentScopes() {
  return []
}

function transferRecords(enrollment) {
  var raw = enrollment.getString("cambios_escuela")
  if (!raw || raw === "null" || raw === "[]") return []
  try {
    var parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch (_) {
    return []
  }
}

function isValidIsoDate(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  )
}

function readJsonRequestData(c) {
  try {
    var info = $apis.requestInfo(c)
    return JSON.parse(JSON.stringify(info.data || {}))
  } catch (_) {
    var body = new DynamicModel({})
    c.bind(body)
    return JSON.parse(JSON.stringify(body))
  }
}

function sanitizeSchoolTransfers(rawList) {
  if (!Array.isArray(rawList)) return []
  return rawList
    .slice(0, 4)
    .filter((item) => item && typeof item === "object")
    .map((item) => ({
      fecha: typeof item.fecha === "string" ? item.fecha.trim().slice(0, 10) : "",
      causa: typeof item.causa === "string" ? item.causa.trim().slice(0, 200) : "",
      escuelaDestino: typeof item.escuelaDestino === "string" ? item.escuelaDestino.trim().slice(0, 200) : ""
    }))
    .filter((item) => item.fecha || item.causa || item.escuelaDestino)
}

function scopeSnapshot(dao, enrollment) {
  var student = requireRecord(dao, "alumnos", enrollment.getString("alumno_id"))
  var course = requireRecord(dao, "cursos", enrollment.getString("curso_id"))
  var cycle = requireRecord(dao, "ciclos_lectivos", enrollment.getString("ciclo_id"))
  var evidence = {}
  ;["evaluaciones_materia", "cierres_periodo_alumno", "asistencias_cierre_b4"].forEach((collection) => {
    findByFilter(dao, collection, "inscripcion_id = {:id}", "", { id: enrollment.getId() }).forEach((record) => {
      var period = requireRecord(dao, "periodos", record.getString("periodo_id"))
      evidence[period.getInt("numero_periodo")] = true
    })
  })
  findByFilter(dao, "visados_boletin", "inscripcion_id = {:id}", "", { id: enrollment.getId() }).forEach((record) => {
    var workflow = requireRecord(dao, "instancias_carga_boletin", record.getString("instancia_id"))
    var period = requireRecord(dao, "periodos", workflow.getString("periodo_id"))
    evidence[period.getInt("numero_periodo")] = true
  })
  return {
    inscripcionId: enrollment.getId(),
    nombreCompleto: student.getString("apellidos") + ", " + student.getString("nombres"),
    curso: course.getString("nombre"), ciclo: cycle.getInt("ano"),
    cursada: enrollmentScope(enrollment), updated: enrollment.getString("updated"),
    estadoAdministrativo: enrollment.getString("estado"), fechaEgreso: enrollment.getString("fecha_egreso"),
    esAltaTardia: Boolean(enrollment.getBool("es_alta_tardia")),
    esBaja: enrollment.getString("estado") === "Baja",
    bimestresConDatos: Object.keys(evidence).map(Number).sort(),
    escuelaInicial: enrollment.getString("escuela_inicial"),
    fechaIngresoInicial: enrollment.getString("fecha_ingreso_inicial"),
    fechaEgresoInicial: enrollment.getString("fecha_egreso_inicial"),
    cambiosEscuela: transferRecords(enrollment),
    cambioDomicilio: enrollment.getString("cambio_domicilio")
  }
}

function staffEnrollmentScope(c) {
  noStore(c)
  var result
  $app.dao().runInTransaction((dao) => { result = scopeSnapshot(dao, requireRecord(dao, "inscripciones", c.pathParam("inscripcionId"))) })
  return c.json(200, result)
}

function studentEvaluationsSnapshot(dao, enrollment) {
  var base = scopeSnapshot(dao, enrollment)
  var course = requireRecord(dao, "cursos", enrollment.getString("curso_id"))
  var esInicial = !isGradebookCourse(dao, course)
  var reportsModule = require("./teacherReports.js")
  var boletines = esInicial
    ? null
    : {
        b1: enrollmentParticipates(enrollment, 1),
        b2: enrollmentParticipates(enrollment, 2),
        b3: enrollmentParticipates(enrollment, 3),
        b4: enrollmentParticipates(enrollment, 4),
        bimestresBloqueados: base.bimestresConDatos
      }
  return {
    inscripcionId: base.inscripcionId,
    alumnoId: enrollment.getString("alumno_id"),
    nombreCompleto: base.nombreCompleto,
    curso: base.curso,
    ciclo: base.ciclo,
    esInicial: esInicial,
    estadoAdministrativo: base.estadoAdministrativo,
    esAltaTardia: base.esAltaTardia,
    esBaja: base.esBaja,
    fechaIngreso: enrollment.getString("fecha_ingreso") || "",
    fechaEgreso: base.fechaEgreso || "",
    cursada: base.cursada,
    updated: base.updated,
    boletines: boletines,
    informes: reportsModule.getStudentReportParticipation(dao, enrollment, esInicial),
    datosAdministrativos: {
      escuelaInicial: base.escuelaInicial,
      fechaIngresoInicial: base.fechaIngresoInicial,
      fechaEgresoInicial: base.fechaEgresoInicial,
      cambiosEscuela: base.cambiosEscuela,
      cambioDomicilio: base.cambioDomicilio
    }
  }
}

function staffStudentEvaluations(c) {
  noStore(c)
  var result
  $app.dao().runInTransaction((dao) => {
    var enrollment = requireRecord(dao, "inscripciones", c.pathParam("inscripcionId"))
    result = studentEvaluationsSnapshot(dao, enrollment)
  })
  return c.json(200, result)
}

function saveStudentEvaluations(c) {
  noStore(c)
  var data = readJsonRequestData(c)
  var expectedRevision = Number(data.expectedRevision)
  var expectedUpdated = typeof data.expectedUpdated === "string" ? data.expectedUpdated : ""
  if (!Number.isInteger(expectedRevision) || expectedRevision < 0 || !expectedUpdated) {
    throw new BadRequestError("Volvé a leer la participación evaluativa antes de guardar.")
  }

  var registrarBaja = Boolean(data.registrarBaja)
  var hasFechaEgreso = Object.prototype.hasOwnProperty.call(data, "fechaEgreso") && typeof data.fechaEgreso === "string"
  var fechaEgreso = hasFechaEgreso ? data.fechaEgreso.trim() : ""
  if (registrarBaja && !isValidIsoDate(fechaEgreso)) {
    throw new BadRequestError("Indicá una fecha de baja válida.")
  }
  if (!registrarBaja && hasFechaEgreso && fechaEgreso && !isValidIsoDate(fechaEgreso)) {
    throw new BadRequestError("Indicá una fecha de baja válida.")
  }

  var hasAdminData = data.datosAdministrativos && typeof data.datosAdministrativos === "object"
  var adminData = hasAdminData ? data.datosAdministrativos : null
  if (adminData) {
    if (adminData.fechaIngresoInicial && !isValidIsoDate(String(adminData.fechaIngresoInicial))) {
      throw new BadRequestError("Indicá una fecha de ingreso inicial válida.")
    }
    if (adminData.fechaEgresoInicial && !isValidIsoDate(String(adminData.fechaEgresoInicial))) {
      throw new BadRequestError("Indicá una fecha de egreso inicial válida.")
    }
  }

  var status = 200
  var result
  $app.dao().runInTransaction((dao) => {
    var enrollment = requireRecord(dao, "inscripciones", c.pathParam("inscripcionId"))
    var before = scopeSnapshot(dao, enrollment)
    if (before.cursada.revision !== expectedRevision || before.updated !== expectedUpdated) {
      status = 409
      result = { message: "La matrícula cambió en otra sesión. Volvé a cargar antes de guardar." }
      return
    }

    var course = requireRecord(dao, "cursos", enrollment.getString("curso_id"))
    var esInicial = !isGradebookCourse(dao, course)
    var reportsModule = require("./teacherReports.js")
    var wasBaja = before.esBaja
    var nextIsBaja = wasBaja || registrarBaja
    var wasAltaTardia = before.esAltaTardia
    var hasAltaTardiaInput = typeof data.esAltaTardia === "boolean"
    var nextAltaTardia = hasAltaTardiaInput ? data.esAltaTardia : wasAltaTardia

    var boletinesChanged = false
    var nextEstadoCursada = before.cursada.estado
    var nextDesde = before.cursada.desde
    var nextHasta = before.cursada.hasta

    if (!esInicial) {
      var hasBoletinesInput = data.boletines && typeof data.boletines === "object" && Object.keys(data.boletines).length > 0
      var activeTerms = []
      if (hasBoletinesInput) {
        if (data.boletines.b1) activeTerms.push(1)
        if (data.boletines.b2) activeTerms.push(2)
        if (data.boletines.b3) activeTerms.push(3)
        if (data.boletines.b4) activeTerms.push(4)
      } else {
        if (enrollmentParticipates(enrollment, 1)) activeTerms.push(1)
        if (enrollmentParticipates(enrollment, 2)) activeTerms.push(2)
        if (enrollmentParticipates(enrollment, 3)) activeTerms.push(3)
        if (enrollmentParticipates(enrollment, 4)) activeTerms.push(4)
      }

      if (activeTerms.length > 0) {
        var minTerm = activeTerms[0]
        var maxTerm = activeTerms[activeTerms.length - 1]
        if (maxTerm - minTerm + 1 !== activeTerms.length) {
          throw new BadRequestError("En boletines los bimestres activos deben ser consecutivos.")
        }
      }

      var nextSinCursada = activeTerms.length === 0
      nextDesde = nextSinCursada ? 0 : activeTerms[0]
      nextHasta = nextSinCursada ? 0 : activeTerms[activeTerms.length - 1]
      nextEstadoCursada = nextSinCursada ? "SIN_CURSADA" : "CONFIRMADA"

      if (!nextAltaTardia && !nextIsBaja && (nextSinCursada || nextDesde !== 1 || nextHasta !== 4)) {
        throw new BadRequestError("En un alumno regular sin Alta Tardía ni Baja, todos los bimestres de boletines deben permanecer activos.")
      }
      if (!nextAltaTardia && !nextSinCursada && nextDesde > 1) {
        throw new BadRequestError("Para excluir bimestres iniciales (empezar después del 1.º bimestre), el alumno debe estar marcado como Alta Tardía.")
      }
      if (!nextIsBaja && (nextSinCursada || nextHasta < 4)) {
        throw new BadRequestError("Para excluir bimestres finales o marcar sin cursada, primero debés registrar la Baja del alumno.")
      }

      var conflicts = before.bimestresConDatos.filter((number) => nextSinCursada || number < nextDesde || number > nextHasta)
      if (conflicts.length > 0) {
        status = 409
        result = {
          message: "No se pueden desactivar los bimestres " + conflicts.join(", ") + " porque ya registran notas, cierres o entregas en boletines.",
          bimestres: conflicts
        }
        return
      }

      boletinesChanged =
        before.cursada.estado !== nextEstadoCursada ||
        before.cursada.desde !== nextDesde ||
        before.cursada.hasta !== nextHasta
    }

    var currentReports = reportsModule.getStudentReportParticipation(dao, enrollment, esInicial)
    var desiredReportsMap = {}
    var deliveredByType = {}
    currentReports.forEach((item) => {
      desiredReportsMap[item.tipoInforme] = Boolean(item.evaluable)
      deliveredByType[item.tipoInforme] = item.materiasEntregadas || []
    })

    if (Array.isArray(data.informes)) {
      data.informes.forEach((entry) => {
        if (!entry || typeof entry !== "object") return
        var tipo = typeof entry.tipoInforme === "string" ? entry.tipoInforme.trim() : ""
        if (!tipo) return
        if (!Object.prototype.hasOwnProperty.call(desiredReportsMap, tipo)) {
          throw new BadRequestError("El tipo de informe " + tipo + " no aplica al nivel de este curso.")
        }
        if (typeof entry.evaluable !== "boolean") {
          throw new BadRequestError("La participación evaluable del informe debe ser booleana.")
        }
        desiredReportsMap[tipo] = entry.evaluable
      })
    }

    var finalInformesEntries = currentReports.map((item) => ({
      tipoInforme: item.tipoInforme,
      evaluable: Boolean(desiredReportsMap[item.tipoInforme])
    }))

    if (!nextAltaTardia && !nextIsBaja && finalInformesEntries.some((item) => !item.evaluable)) {
      throw new BadRequestError("En un alumno regular sin Alta Tardía ni Baja, todos los informes deben permanecer activos.")
    }

    for (var ri = 0; ri < finalInformesEntries.length; ri += 1) {
      var reportItem = finalInformesEntries[ri]
      var deliveredList = deliveredByType[reportItem.tipoInforme] || []
      if (!reportItem.evaluable && deliveredList.length > 0) {
        status = 409
        result = {
          message:
            "No se puede excluir de " +
            reportItem.tipoInforme +
            " porque el alumno ya figura en la entrega de " +
            deliveredList.join(", ") +
            "."
        }
        return
      }
    }

    var enrollmentDirty = false
    if (wasAltaTardia !== nextAltaTardia) {
      enrollment.set("es_alta_tardia", nextAltaTardia)
      enrollmentDirty = true
    }

    if (!esInicial && boletinesChanged) {
      enrollment.set("cursada_estado", nextEstadoCursada)
      enrollment.set("bimestre_desde", nextDesde)
      enrollment.set("bimestre_hasta", nextHasta)
      enrollmentDirty = true
    }

    var bajaChanged = false
    if (registrarBaja && !wasBaja) {
      enrollment.set("estado", "Baja")
      enrollment.set("fecha_egreso", fechaEgreso + " 00:00:00.000Z")
      bajaChanged = true
      enrollmentDirty = true
    } else if (nextIsBaja && hasFechaEgreso && fechaEgreso) {
      var formattedExit = fechaEgreso + " 00:00:00.000Z"
      if (enrollment.getString("fecha_egreso") !== formattedExit) {
        enrollment.set("fecha_egreso", formattedExit)
        bajaChanged = true
        enrollmentDirty = true
      }
    }

    var adminChanged = false
    if (adminData) {
      if (typeof adminData.escuelaInicial === "string") {
        var nextEscuelaInicial = adminData.escuelaInicial.trim()
        if (enrollment.getString("escuela_inicial") !== nextEscuelaInicial) {
          enrollment.set("escuela_inicial", nextEscuelaInicial)
          adminChanged = true
        }
      }
      if (typeof adminData.fechaIngresoInicial === "string") {
        var nextFechaIng = adminData.fechaIngresoInicial ? adminData.fechaIngresoInicial.trim() + " 00:00:00.000Z" : ""
        if (enrollment.getString("fecha_ingreso_inicial") !== nextFechaIng) {
          enrollment.set("fecha_ingreso_inicial", nextFechaIng)
          adminChanged = true
        }
      }
      if (typeof adminData.fechaEgresoInicial === "string") {
        var nextFechaEgr = adminData.fechaEgresoInicial ? adminData.fechaEgresoInicial.trim() + " 00:00:00.000Z" : ""
        if (enrollment.getString("fecha_egreso_inicial") !== nextFechaEgr) {
          enrollment.set("fecha_egreso_inicial", nextFechaEgr)
          adminChanged = true
        }
      }
      if (Array.isArray(adminData.cambiosEscuela)) {
        var serializedTransfers = JSON.stringify(sanitizeSchoolTransfers(adminData.cambiosEscuela))
        if (enrollment.getString("cambios_escuela") !== serializedTransfers) {
          enrollment.set("cambios_escuela", serializedTransfers)
          adminChanged = true
        }
      }
      if (typeof adminData.cambioDomicilio === "string") {
        var nextDomicilio = adminData.cambioDomicilio.trim()
        if (enrollment.getString("cambio_domicilio") !== nextDomicilio) {
          enrollment.set("cambio_domicilio", nextDomicilio)
          adminChanged = true
        }
      }
      if (adminChanged) enrollmentDirty = true
    }

    if (enrollmentDirty) {
      enrollment.set("revision_cursada", before.cursada.revision + 1)
      dao.saveRecord(enrollment)
    }

    var reportRes = reportsModule.applyStudentReportParticipation(
      dao,
      enrollment,
      esInicial,
      finalInformesEntries
    )
    if (reportRes.conflictMessage) {
      throw new BadRequestError(reportRes.conflictMessage)
    }

    if (boletinesChanged || bajaChanged || adminChanged) {
      findByFilter(
        dao,
        "instancias_carga_boletin",
        "curso_id = {:course} && periodo_id.ciclo_id = {:cycle}",
        "",
        { course: enrollment.getString("curso_id"), cycle: enrollment.getString("ciclo_id") }
      ).forEach((workflow) => {
        workflow.set("revision", workflow.getInt("revision") + 1)
        dao.saveRecord(workflow)
      })
    }

    if (bajaChanged) {
      try {
        findByFilter(
          dao,
          "instancias_informe",
          "curso_id = {:course} && ciclo_id = {:cycle}",
          "",
          { course: enrollment.getString("curso_id"), cycle: enrollment.getString("ciclo_id") }
        ).forEach((reportWorkflow) => {
          reportWorkflow.set("revision", reportWorkflow.getInt("revision") + 1)
          dao.saveRecord(reportWorkflow)
        })
      } catch (_) {}
    }

    result = studentEvaluationsSnapshot(dao, requireRecord(dao, "inscripciones", enrollment.getId()))
  })

  return c.json(status, result)
}

function saveEnrollmentScope(c) {
  noStore(c)
  var body = new DynamicModel({ expectedRevision: -1, expectedUpdated: "", desde: 0, hasta: 0, sinCursada: false, registrarBaja: false, fechaEgreso: "", escuelaInicial: "", fechaIngresoInicial: "", fechaEgresoInicial: "", cambiosEscuela: [], cambioDomicilio: "" })
  c.bind(body)
  var data = JSON.parse(JSON.stringify(body))
  if (!Number.isInteger(data.expectedRevision) || data.expectedRevision < 0 || !data.expectedUpdated) throw new BadRequestError("Volvé a leer la cursada antes de guardar.")
  if (!data.sinCursada && (!Number.isInteger(data.desde) || !Number.isInteger(data.hasta) || data.desde < 1 || data.hasta > 4 || data.desde > data.hasta)) throw new BadRequestError("Indicá un rango válido entre el primer y el cuarto bimestre.")
  if (data.registrarBaja && !isValidIsoDate(data.fechaEgreso)) throw new BadRequestError("Indicá una fecha de baja válida.")
  if (data.fechaIngresoInicial && !isValidIsoDate(data.fechaIngresoInicial)) throw new BadRequestError("Indicá una fecha de ingreso inicial válida.")
  if (data.fechaEgresoInicial && !isValidIsoDate(data.fechaEgresoInicial)) throw new BadRequestError("Indicá una fecha de egreso inicial válida.")
  var status = 200
  var result
  $app.dao().runInTransaction((dao) => {
    var enrollment = requireRecord(dao, "inscripciones", c.pathParam("inscripcionId"))
    var before = scopeSnapshot(dao, enrollment)
    if (before.cursada.revision !== data.expectedRevision || before.updated !== data.expectedUpdated) {
      status = 409
      result = { message: "La matrícula cambió. Volvé a cargar la cursada antes de guardar." }
      return
    }
    var nextIsBaja = before.esBaja || Boolean(data.registrarBaja)
    if (!nextIsBaja && (data.sinCursada || data.hasta < 4)) {
      throw new BadRequestError("Para excluir bimestres finales o marcar sin cursada, primero debés registrar la Baja del alumno.")
    }
    var conflicts = before.bimestresConDatos.filter((number) => data.sinCursada || number < data.desde || number > data.hasta)
    if (conflicts.length) {
      status = 409
      result = { message: "El rango deja fuera bimestres con notas, cierres o entregas: " + conflicts.join(", ") + ". Revisá esos antecedentes antes de cambiar la cursada.", bimestres: conflicts }
      return
    }
    enrollment.set("cursada_estado", data.sinCursada ? "SIN_CURSADA" : "CONFIRMADA")
    enrollment.set("bimestre_desde", data.sinCursada ? 0 : data.desde)
    enrollment.set("bimestre_hasta", data.sinCursada ? 0 : data.hasta)
    if (!data.sinCursada && data.desde > 1) {
      enrollment.set("es_alta_tardia", true)
    }
    enrollment.set("revision_cursada", before.cursada.revision + 1)
    if (data.registrarBaja) {
      enrollment.set("estado", "Baja")
      enrollment.set("fecha_egreso", data.fechaEgreso + " 00:00:00.000Z")
    }
    if (typeof data.escuelaInicial === "string") enrollment.set("escuela_inicial", data.escuelaInicial.trim())
    if (typeof data.fechaIngresoInicial === "string") enrollment.set("fecha_ingreso_inicial", data.fechaIngresoInicial ? data.fechaIngresoInicial + " 00:00:00.000Z" : "")
    if (typeof data.fechaEgresoInicial === "string") enrollment.set("fecha_egreso_inicial", data.fechaEgresoInicial ? data.fechaEgresoInicial + " 00:00:00.000Z" : "")
    if (Array.isArray(data.cambiosEscuela)) enrollment.set("cambios_escuela", JSON.stringify(sanitizeSchoolTransfers(data.cambiosEscuela)))
    if (typeof data.cambioDomicilio === "string") enrollment.set("cambio_domicilio", data.cambioDomicilio.trim())
    dao.saveRecord(enrollment)
    findByFilter(dao, "instancias_carga_boletin", "curso_id = {:course} && periodo_id.ciclo_id = {:cycle}", "", { course: enrollment.getString("curso_id"), cycle: enrollment.getString("ciclo_id") }).forEach((workflow) => {
      workflow.set("revision", workflow.getInt("revision") + 1)
      dao.saveRecord(workflow)
    })
    try {
      findByFilter(dao, "instancias_informe", "curso_id = {:course} && ciclo_id = {:cycle}", "", { course: enrollment.getString("curso_id"), cycle: enrollment.getString("ciclo_id") }).forEach((reportWorkflow) => {
        reportWorkflow.set("revision", reportWorkflow.getInt("revision") + 1)
        dao.saveRecord(reportWorkflow)
      })
    } catch (_) {}
    result = scopeSnapshot(dao, enrollment)
  })
  return c.json(status, result)
}

function evaluatePdfEligibility(dao, enrollment, cutoff) {
  const number = cutoff.getInt("numero_periodo")
  if (number < 1 || number > 4 || enrollment.getString("ciclo_id") !== cutoff.getString("ciclo_id")) {
    throw new BadRequestError("El período no corresponde a esta matrícula.")
  }
  const periods = dao.findRecordsByFilter("periodos", "ciclo_id = {:cycle}", "numero_periodo", 0, 0, { cycle: cutoff.getString("ciclo_id") })
  const dependencies = []
  const reasons = []
  const scope = enrollmentScope(enrollment)
  if (scope.estado !== "PENDIENTE" && !enrollmentParticipates(enrollment, number)) reasons.push("El bimestre no pertenece a la cursada evaluable confirmada.")
  for (let n = firstEvaluableTerm(enrollment); n <= number; n++) {
    const matching = periods.filter((period) => period.getInt("numero_periodo") === n)
    let reason = ""
    let approval = null
    const period = matching.length === 1 ? matching[0] : null
    if (!period) {
      reason = "El bimestre " + n + " no tiene una configuración única."
    } else {
      const workflows = dao.findRecordsByFilter("instancias_carga_boletin", "curso_id = {:course} && periodo_id = {:period}", "", 0, 0, { course: enrollment.getString("curso_id"), period: period.getId() })
      if (workflows.length !== 1 || workflows[0].getString("estado") !== "CONTROL_DIRECTIVO") {
        reason = "Falta entregar a dirección el bimestre " + n + "."
      } else {
        const approvals = dao.findRecordsByFilter("visados_boletin", "instancia_id = {:workflow} && inscripcion_id = {:enrollment}", "", 0, 0, { workflow: workflows[0].getId(), enrollment: enrollment.getId() })
        approval = approvals.length === 1 ? approvals[0] : null
        if (!approval) reason = "Falta incorporar o resolver el historial del alumno en el bimestre " + n + "."
        else if (approval.getString("estado") !== "VISADO") reason = "Falta visar el bimestre " + n + "."
        else if (approval.getInt("revision_contenido") !== approval.getInt("revision_visada") || approval.getInt("generacion_visado") < 1) reason = "Debe revisarse nuevamente el visado del bimestre " + n + "."
      }
    }
    if (reason) reasons.push(reason)
    dependencies.push({
      bimestre: n,
      periodoId: period ? period.getId() : null,
      visadoId: approval ? approval.getId() : null,
      generacionVisado: approval ? approval.getInt("generacion_visado") : null,
      revisionContenido: approval ? approval.getInt("revision_contenido") : null,
      revisionVisada: approval && approval.getString("estado") === "VISADO" ? approval.getInt("revision_visada") : null,
      vigente: !reason,
      motivo: reason || null
    })
  }
  return { elegiblePorVisados: reasons.length === 0, motivos: reasons, dependencias: dependencies }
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

function validateAccessRecord(record) {
  if (!record) {
    throw new UnauthorizedError("El enlace no es válido o ya no está disponible.")
  }

  var courseId = record.getString("curso_id")
  var periodId = record.getString("periodo_id")
  if (!courseId || !periodId || record.getString("materia_id")) {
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
  var record = findFirst(dao, "tokens_acceso_docente", "token_hash", $security.sha256(secret))
  return validateAccessRecord(record)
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

function isGradebookCourse(dao, course) {
  var record = typeof course === "string" ? requireRecord(dao, "cursos", course) : course
  return Boolean(record.getString("escala_id"))
}

function requireGradebookCourse(dao, course) {
  var record = typeof course === "string" ? requireRecord(dao, "cursos", course) : course
  if (!isGradebookCourse(dao, record)) {
    throw new BadRequestError("Este curso no participa del régimen de boletines.")
  }
  return record
}


function findWorkflow(dao, courseId, periodId) {
  return findFirstByFilter(
    dao,
    "instancias_carga_boletin",
    "curso_id = {:courseId} && periodo_id = {:periodId}",
    { courseId: courseId, periodId: periodId }
  )
}

function findApproval(dao, workflowId, enrollmentId) {
  return findFirstByFilter(
    dao,
    "visados_boletin",
    "instancia_id = {:workflowId} && inscripcion_id = {:enrollmentId}",
    { workflowId: workflowId, enrollmentId: enrollmentId }
  )
}

function requireApproval(dao, workflow, enrollmentId) {
  var approval = findApproval(dao, workflow.getId(), enrollmentId)
  if (!approval) {
    throw new ForbiddenError("El alumno no pertenece a la entrega de este bimestre.")
  }
  return approval
}

function currentEnrollments(dao, workflow) {
  var period = requireRecord(dao, "periodos", workflow.getString("periodo_id"))
  return courseEnrollments(dao, workflow.getString("curso_id"), period.getString("ciclo_id"))
    .filter((enrollment) => enrollmentParticipates(enrollment, period.getInt("numero_periodo")))
}

function missingReviewEnrollments(dao, workflow, approvals) {
  var included = {}
  approvals.forEach((approval) => { included[approval.getString("inscripcion_id")] = true })
  return currentEnrollments(dao, workflow).filter((enrollment) => !included[enrollment.getId()])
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

function isNoCorrespondeScaleLabel(label) {
  var normalized = String(label || "")
    .trim()
    .toLowerCase()
    .replace(/[áàäâ]/g, "a")
    .replace(/[éèëê]/g, "e")
    .replace(/[íìïî]/g, "i")
    .replace(/[óòöô]/g, "o")
    .replace(/[úùüû]/g, "u")
  return normalized === "no corresponde" || normalized.indexOf("no corresponde") === 0 || normalized === "nc"
}

function extractExplicitScaleNumber(label) {
  var match = String(label || "").trim().match(/(10|[1-9])$/)
  return match ? Number(match[1]) : null
}

function buildEffectiveScaleWeights(valuesById) {
  var candidates = []
  Object.keys(valuesById).forEach((id) => {
    var rec = valuesById[id]
    if (!rec) return
    var label = rec.getString("etiqueta")
    if (isNoCorrespondeScaleLabel(label)) return
    var rawWeight = rec.getFloat("peso_numerico")
    var explicitNumber = extractExplicitScaleNumber(label)
    if (!(isFinite(rawWeight) && rawWeight > 0) && explicitNumber === null) return
    candidates.push({
      id: id,
      record: rec,
      label: label,
      rawWeight: isFinite(rawWeight) && rawWeight > 0 ? rawWeight : 0,
      order: rec.getInt("orden_visual") || 0,
      explicitNumber: explicitNumber
    })
  })

  var hasExplicitNumericScale = candidates.length > 0 && candidates.every((item) => item.explicitNumber !== null)
  var weightById = {}
  var weightedValuesList = []

  if (hasExplicitNumericScale) {
    candidates.forEach((item) => {
      var effectiveWeight = item.rawWeight > 0 ? item.rawWeight : item.explicitNumber
      weightById[item.id] = effectiveWeight
      weightedValuesList.push({ record: item.record, weight: effectiveWeight })
    })
    return { weightById: weightById, weightedValuesList: weightedValuesList }
  }

  candidates.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order
    if (a.rawWeight !== b.rawWeight) return a.rawWeight - b.rawWeight
    return a.label.localeCompare(b.label)
  })
  candidates.forEach((item, index) => {
    var effectiveWeight = index + 1
    weightById[item.id] = effectiveWeight
    weightedValuesList.push({ record: item.record, weight: effectiveWeight })
  })
  return { weightById: weightById, weightedValuesList: weightedValuesList }
}

function findClosestScaleRecord(valuesList, targetWeight) {
  var best = null
  var bestDiff = Infinity
  valuesList.forEach((entry) => {
    var diff = Math.abs(entry.weight - targetWeight)
    if (diff < bestDiff) {
      bestDiff = diff
      best = entry.record
    }
  })
  return best
}

function evaluateSubjectAverageCoherence(courseMaterialId, subjectName, generalValueId, criteriaValueIds, valuesById, weightById, weightedValuesList) {
  if (!generalValueId) return null
  var generalRec = valuesById[generalValueId]
  var generalWeight = weightById[generalValueId]
  if (!generalRec || generalWeight === undefined) return null
  var weights = []
  criteriaValueIds.forEach((valueId) => {
    var w = weightById[valueId]
    if (w !== undefined) weights.push(w)
  })
  if (weights.length === 0) return null
  var sum = 0
  weights.forEach((w) => { sum += w })
  var avg = sum / weights.length
  if (Math.abs(generalWeight - avg) < 1) return null
  var suggested = findClosestScaleRecord(weightedValuesList, avg)
  return {
    cursoMateriaId: courseMaterialId,
    materiaNombre: subjectName,
    promedioNumerico: Math.round(avg * 10) / 10,
    calificacionGeneralEtiqueta: generalRec.getString("etiqueta"),
    calificacionSugeridaEtiqueta: suggested ? suggested.getString("etiqueta") : null
  }
}

function staffCourseRosterPreview(c) {
  noStore(c)
  var response
  $app.dao().runInTransaction((txDao) => {
    var course = requireGradebookCourse(txDao, c.pathParam("cursoId"))
    var period = requireRecord(txDao, "periodos", c.pathParam("periodoId"))
    var termNumber = period.getInt("numero_periodo")
    var enrollments = courseEnrollments(txDao, course.getId(), period.getString("ciclo_id"))
    var workflow = findWorkflow(txDao, course.getId(), period.getId())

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
      if (enrollmentParticipates(enrollment, termNumber)) {
        evaluables.push({
          inscripcionId: baseItem.inscripcionId,
          alumnoId: baseItem.alumnoId,
          numeroOrden: baseItem.numeroOrden,
          nombreCompleto: baseItem.nombreCompleto,
          estadoAdministrativo: baseItem.estadoAdministrativo,
          completo: workflow ? studentReadyForApproval(txDao, workflow, enrollment) : null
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

function staffReview(c) {
  noStore(c)
  var response
  $app.dao().runInTransaction((txDao) => {
    var course = requireGradebookCourse(txDao, c.pathParam("cursoId"))
    var period = requireRecord(txDao, "periodos", c.pathParam("periodoId"))
    var workflow = requireStaffWorkflow(txDao, course.getId(), period.getId())
    var approvals = findByFilter(
      txDao,
      "visados_boletin",
      "instancia_id = {:workflowId}",
      "created",
      { workflowId: workflow.getId() }
    )
    var missingEnrollments = missingReviewEnrollments(txDao, workflow, approvals)

    var materials = courseMaterials(txDao, workflow)
    var academicMaterials = []
    materials.forEach((mat) => {
      var subject = requireRecord(txDao, "materias", mat.getString("materia_id"))
      var subjectName = subject.getString("nombre")
      if (!isConductSubjectName(subjectName)) {
        academicMaterials.push({ id: mat.getId(), nombre: subjectName })
      }
    })
    var valuesById = scaleValueMap(txDao, workflow)
    var effectiveScale = buildEffectiveScaleWeights(valuesById)
    var weightById = effectiveScale.weightById
    var weightedValuesList = effectiveScale.weightedValuesList

    var evalRows = arrayOf(new DynamicModel({
      id: "",
      inscripcion_id: "",
      curso_materia_id: "",
      ppi: false,
      calificacion_general_id: ""
    }))
    txDao.db().newQuery(
      "SELECT em.id AS id, em.inscripcion_id AS inscripcion_id, em.curso_materia_id AS curso_materia_id, " +
      "COALESCE(em.ppi, 0) AS ppi, COALESCE(em.calificacion_general_id, '') AS calificacion_general_id " +
      "FROM evaluaciones_materia em " +
      "INNER JOIN inscripciones i ON i.id = em.inscripcion_id " +
      "WHERE i.curso_id = {:courseId} AND em.periodo_id = {:periodId}"
    ).bind({ courseId: course.getId(), periodId: period.getId() }).all(evalRows)

    var evalByEnrollmentAndMaterial = {}
    evalRows.forEach((row) => {
      evalByEnrollmentAndMaterial[row.inscripcion_id + ":" + row.curso_materia_id] = row
    })

    var currentTerm = period.getInt("numero_periodo")
    var lastPriorPpiByScope = {}
    if (currentTerm > 1) {
      var priorPpiRows = arrayOf(new DynamicModel({
        inscripcion_id: "",
        curso_materia_id: "",
        ppi: false,
        numero_periodo: 0
      }))
      txDao.db().newQuery(
        "SELECT em.inscripcion_id AS inscripcion_id, em.curso_materia_id AS curso_materia_id, " +
        "COALESCE(em.ppi, 0) AS ppi, p.numero_periodo AS numero_periodo " +
        "FROM evaluaciones_materia em " +
        "INNER JOIN inscripciones i ON i.id = em.inscripcion_id " +
        "INNER JOIN periodos p ON p.id = em.periodo_id " +
        "WHERE i.curso_id = {:courseId} AND p.ciclo_id = {:cycleId} AND p.numero_periodo < {:currentTerm} " +
        "ORDER BY p.numero_periodo DESC"
      ).bind({
        courseId: course.getId(),
        cycleId: period.getString("ciclo_id"),
        currentTerm: currentTerm
      }).all(priorPpiRows)

      priorPpiRows.forEach((row) => {
        var key = row.inscripcion_id + ":" + row.curso_materia_id
        if (!lastPriorPpiByScope[key]) {
          lastPriorPpiByScope[key] = {
            bimestre: Number(row.numero_periodo) || 1,
            ppi: Boolean(row.ppi)
          }
        }
      })
    }

    var critRows = arrayOf(new DynamicModel({
      evaluacion_materia_id: "",
      valor_escala_id: ""
    }))
    txDao.db().newQuery(
      "SELECT ec.evaluacion_materia_id AS evaluacion_materia_id, COALESCE(ec.valor_escala_id, '') AS valor_escala_id " +
      "FROM evaluaciones_criterios ec " +
      "INNER JOIN evaluaciones_materia em ON em.id = ec.evaluacion_materia_id " +
      "INNER JOIN inscripciones i ON i.id = em.inscripcion_id " +
      "WHERE i.curso_id = {:courseId} AND em.periodo_id = {:periodId}"
    ).bind({ courseId: course.getId(), periodId: period.getId() }).all(critRows)

    var criteriaValueIdsByEvalId = {}
    critRows.forEach((row) => {
      if (!row.valor_escala_id) return
      if (!criteriaValueIdsByEvalId[row.evaluacion_materia_id]) {
        criteriaValueIdsByEvalId[row.evaluacion_materia_id] = []
      }
      criteriaValueIdsByEvalId[row.evaluacion_materia_id].push(row.valor_escala_id)
    })

    var approvedCount = 0
    var students = approvals.map((approval) => {
      if (approval.getString("estado") === "VISADO") approvedCount += 1
      var enrollment = requireRecord(txDao, "inscripciones", approval.getString("inscripcion_id"))
      var student = requireRecord(txDao, "alumnos", enrollment.getString("alumno_id"))
      var firstTerm = firstEvaluableTerm(enrollment)
      var sugerenciasPromedio = []
      var sugerenciasPpi = []
      academicMaterials.forEach((mat) => {
        var scopeKey = enrollment.getId() + ":" + mat.id
        var ev = evalByEnrollmentAndMaterial[scopeKey]
        if (!ev) return
        var criteriaIds = criteriaValueIdsByEvalId[ev.id] || []
        var suggestion = evaluateSubjectAverageCoherence(
          mat.id,
          mat.nombre,
          ev.calificacion_general_id,
          criteriaIds,
          valuesById,
          weightById,
          weightedValuesList
        )
        if (suggestion) {
          sugerenciasPromedio.push(suggestion)
        }
        var priorPpi = lastPriorPpiByScope[scopeKey]
        if (priorPpi && priorPpi.bimestre >= firstTerm && Boolean(ev.ppi) !== priorPpi.ppi) {
          sugerenciasPpi.push({
            cursoMateriaId: mat.id,
            materiaNombre: mat.nombre,
            bimestreAnterior: priorPpi.bimestre,
            ppiAnterior: priorPpi.ppi,
            ppiActual: Boolean(ev.ppi)
          })
        }
      })
      return Object.assign(approvalDto(approval), {
        nombreCompleto: (student.getString("apellidos") + ", " + student.getString("nombres")).trim(),
        numeroOrden: enrollment.getInt("numero_orden") || null,
        elegibilidadPdf: evaluatePdfEligibility(txDao, enrollment, period),
        preparacionDocumental: documentPreparation(txDao, enrollment, period, student),
        sugerenciasPromedio: sugerenciasPromedio,
        sugerenciasPpi: sugerenciasPpi
      })
    })
    var approvedEnrollmentIds = {}
    approvals.forEach((approval) => {
      approvedEnrollmentIds[approval.getString("inscripcion_id")] = true
    })
    var missingEnrollmentIds = {}
    missingEnrollments.forEach((enrollment) => {
      missingEnrollmentIds[enrollment.getId()] = true
    })
    var excludedStudents = courseEnrollments(txDao, course.getId(), period.getString("ciclo_id"))
      .filter((enrollment) => !approvedEnrollmentIds[enrollment.getId()] && !missingEnrollmentIds[enrollment.getId()])
      .map((enrollment) => {
        var student = requireRecord(txDao, "alumnos", enrollment.getString("alumno_id"))
        return {
          inscripcionId: enrollment.getId(),
          alumnoId: student.getId(),
          numeroOrden: enrollment.getInt("numero_orden") || null,
          apellidos: student.getString("apellidos"),
          nombres: student.getString("nombres"),
          nombreCompleto: (student.getString("apellidos") + ", " + student.getString("nombres")).trim(),
          estadoAdministrativo: enrollment.getString("estado") || "Regular"
        }
      })
    excludedStudents.sort((a, b) => {
      if (a.numeroOrden !== null && b.numeroOrden !== null && a.numeroOrden !== b.numeroOrden) {
        return a.numeroOrden - b.numeroOrden
      }
      return a.nombreCompleto.localeCompare(b.nombreCompleto)
    })

    response = {
      instancia: workflowDto(workflow),
      etapa: approvals.length > 0 && approvedCount === approvals.length && missingEnrollments.length === 0 ? "LISTO_PARA_PDF" : "REVISION_DIRECTIVA",
      totalBoletines: approvals.length,
      visados: approvedCount,
      alumnosSinIncorporar: missingEnrollments.length,
      inscripcionesEvaluables: currentEnrollments(txDao, workflow).map((enrollment) => enrollment.getId()),
      boletines: students,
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
    var course = requireRecord(txDao, "cursos", c.pathParam("cursoId"))
    var period = requireRecord(txDao, "periodos", c.pathParam("periodoId"))
    var workflow = requireStaffWorkflow(txDao, course.getId(), period.getId())
    if (workflow.getInt("revision") !== expectedRevision) {
      conflictRevision = workflow.getInt("revision")
      return
    }
    var approvals = findByFilter(
      txDao,
      "visados_boletin",
      "instancia_id = {:workflowId}",
      "",
      { workflowId: workflow.getId() }
    )
    var missing = missingReviewEnrollments(txDao, workflow, approvals)
    var collection = txDao.findCollectionByNameOrId("visados_boletin")
    missing.forEach((enrollment) => {
      var approval = new Record(collection)
      approval.set("instancia_id", workflow.getId())
      approval.set("inscripcion_id", enrollment.getId())
      approval.set("estado", "PENDIENTE_REVISION")
      approval.set("revision_contenido", 0)
      txDao.saveRecord(approval)
    })
    if (missing.length > 0) {
      workflow.set("revision", workflow.getInt("revision") + 1)
      txDao.saveRecord(workflow)
    }
    result = { instancia: workflowDto(workflow), incorporados: missing.length }
  })
  if (conflictRevision !== null) {
    return c.json(409, { message: "El curso cambió desde la última lectura.", currentRevision: conflictRevision })
  }
  return c.json(200, result)
}

function changeApproval(c, approve) {
  noStore(c)
  var body = new DynamicModel({ periodoId: "", expectedRevision: -1, expectedContentRevision: -1 })
  c.bind(body)
  var data = JSON.parse(JSON.stringify(body))
  var expectedRevision = Number(data.expectedRevision)
  var expectedContentRevision = Number(data.expectedContentRevision)
  if (
    !isFinite(expectedRevision) || expectedRevision < 0 || Math.floor(expectedRevision) !== expectedRevision ||
    !isFinite(expectedContentRevision) || expectedContentRevision < 0 || Math.floor(expectedContentRevision) !== expectedContentRevision
  ) {
    throw new BadRequestError("La revisión esperada no es válida.")
  }
  var response
  var conflictRevision = null
  $app.dao().runInTransaction((txDao) => {
    var enrollment = requireRecord(txDao, "inscripciones", c.pathParam("inscripcionId"))
    var period = requireRecord(txDao, "periodos", stringValue(data.periodoId, 15))
    if (enrollment.getString("ciclo_id") !== period.getString("ciclo_id")) {
      throw new ForbiddenError("El alumno no pertenece al ciclo seleccionado.")
    }
    var workflow = requireStaffWorkflow(txDao, enrollment.getString("curso_id"), period.getId())
    var approval = requireApproval(txDao, workflow, enrollment.getId())
    if (workflow.getInt("revision") !== expectedRevision || approval.getInt("revision_contenido") !== expectedContentRevision) {
      conflictRevision = workflow.getInt("revision")
      return
    }
    if ((approve && approval.getString("estado") === "VISADO") || (!approve && approval.getString("estado") === "PENDIENTE_REVISION")) {
      response = { instancia: workflowDto(workflow), boletin: approvalDto(approval) }
      return
    }
    approval.set("generacion_visado", approval.getInt("generacion_visado") + 1)
    if (approve) {
      if (!studentReadyForApproval(txDao, workflow, enrollment)) {
        throw new BadRequestError("El boletín del alumno todavía está incompleto.")
      }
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
    response = { instancia: workflowDto(workflow), boletin: approvalDto(approval) }
  })
  if (conflictRevision !== null) {
    return c.json(409, { message: "El curso cambió desde la última lectura.", currentRevision: conflictRevision })
  }
  return c.json(200, response)
}

function approveStudent(c) {
  return changeApproval(c, true)
}

function revokeStudentApproval(c) {
  return changeApproval(c, false)
}

function workflowDto(record) {
  return {
    id: record.getId(),
    estado: record.getString("estado"),
    revision: record.getInt("revision"),
    enviadoAt: record.getString("enviado_at") || null,
    enviadoPor: record.getString("enviado_por") || null
  }
}

function requireDraftWorkflow(dao, access) {
  var workflow = findWorkflow(
    dao,
    access.getString("curso_id"),
    access.getString("periodo_id")
  )
  if (!workflow || workflow.getString("estado") !== "BORRADOR_DOCENTE") {
    throw new ForbiddenError("La carga docente ya no admite modificaciones.")
  }
  return workflow
}

function requireStaffWorkflow(dao, courseId, periodId) {
  var workflow = findWorkflow(dao, courseId, periodId)
  if (!workflow) {
    throw new BadRequestError("No existe una instancia de carga para el curso y período seleccionados.")
  }
  if (workflow.getString("estado") !== "CONTROL_DIRECTIVO") {
    throw new ForbiddenError("La planilla todavía no se encuentra bajo control directivo.")
  }
  return workflow
}

function ensureDraftWorkflow(dao, courseId, periodId) {
  var course = requireGradebookCourse(dao, courseId)
  var workflow = findWorkflow(dao, course.getId(), periodId)
  if (workflow) {
    if (workflow.getString("estado") !== "BORRADOR_DOCENTE") {
      throw new BadRequestError("El período ya se encuentra bajo control directivo.")
    }
    return workflow
  }
  workflow = new Record(dao.findCollectionByNameOrId("instancias_carga_boletin"))
  workflow.set("curso_id", course.getId())
  workflow.set("periodo_id", periodId)
  workflow.set("estado", "BORRADOR_DOCENTE")
  workflow.set("revision", 0)
  dao.saveRecord(workflow)
  return workflow
}

function deleteOtherTokens(dao, courseId, periodId, exceptId) {
  var tokens = findByFilter(
    dao,
    "tokens_acceso_docente",
    "curso_id = {:courseId} && periodo_id = {:periodId}",
    "",
    { courseId: courseId, periodId: periodId }
  )
  tokens.forEach((token) => {
    if (token.getId() === exceptId) return
    dao.deleteRecord(token)
  })
}

function courseMaterials(dao, access) {
  var courseId = access.getString("curso_id")
  var period = requireRecord(dao, "periodos", access.getString("periodo_id"))
  return findByFilter(
    dao,
    "curso_materias",
    "curso_id = {:courseId} && ciclo_id = {:cycleId}",
    "orden_visual",
    { courseId: courseId, cycleId: period.getString("ciclo_id") }
  )
}

function allowedMaterialMap(dao, access) {
  var result = {}
  courseMaterials(dao, access).forEach((record) => {
    result[record.getId()] = record
  })
  return result
}

function requireEnrollment(dao, access, enrollmentId) {
  var enrollment = requireRecord(dao, "inscripciones", enrollmentId)
  var period = requireRecord(dao, "periodos", access.getString("periodo_id"))
  if (
    enrollment.getString("curso_id") !== access.getString("curso_id") ||
    enrollment.getString("ciclo_id") !== period.getString("ciclo_id") ||
    !enrollmentParticipates(enrollment, period.getInt("numero_periodo"))
  ) {
    throw new ForbiddenError("El alumno no pertenece al alcance de este enlace.")
  }
  return enrollment
}

function scaleValueMap(dao, access) {
  var course = requireRecord(dao, "cursos", access.getString("curso_id"))
  var scaleId = course.getString("escala_id")
  var result = {}
  if (!scaleId) return result
  findByFilter(
    dao,
    "valores_escala",
    "escala_id = {:scaleId}",
    "orden_visual",
    { scaleId: scaleId }
  ).forEach((record) => {
    result[record.getId()] = record
  })
  return result
}

function criteriaMap(dao, courseMaterialId) {
  var result = {}
  findByFilter(
    dao,
    "criterios_evaluacion",
    "curso_materia_id = {:courseMaterialId}",
    "orden_visual",
    { courseMaterialId: courseMaterialId }
  ).forEach((record) => {
    result[record.getId()] = record
  })
  return result
}

function tokenDto(record) {
  return {
    id: record.getId(),
    cursoId: record.getString("curso_id"),
    periodoId: record.getString("periodo_id"),
    docenteNombre: record.getString("docente_nombre"),
    recuperable: Boolean(record.getString("token_cifrado"))
  }
}

function materialDto(dao, record) {
  var subject = requireRecord(dao, "materias", record.getString("materia_id"))
  return {
    id: record.getId(),
    cursoId: record.getString("curso_id"),
    cicloId: record.getString("ciclo_id"),
    materiaId: subject.getId(),
    materiaNombre: subject.getString("nombre"),
    ordenVisual: record.getInt("orden_visual")
  }
}

function isConductSubjectName(name) {
  var normalized = String(name || "").trim().toUpperCase()
  return (
    normalized.indexOf("TRABAJO EN EL AULA") !== -1 ||
    normalized.indexOf("TRABAJO PERSONAL") !== -1 ||
    normalized.indexOf("CONVIVENCIA") !== -1 ||
    normalized.indexOf("CONDUCTA") !== -1
  )
}

function isConductSubject(dao, courseMaterial) {
  var subject = requireRecord(dao, "materias", courseMaterial.getString("materia_id"))
  return isConductSubjectName(subject.getString("nombre"))
}

function studentReadyForApproval(dao, workflow, enrollment) {
  var periodId = workflow.getString("periodo_id")
  var materials = courseMaterials(dao, workflow)
  if (materials.length === 0) return false
  var allMaterialsComplete = materials.every((material) => {
    var evaluation = findFirstByFilter(
      dao,
      "evaluaciones_materia",
      "inscripcion_id = {:enrollmentId} && curso_materia_id = {:materialId} && periodo_id = {:periodId}",
      { enrollmentId: enrollment.getId(), materialId: material.getId(), periodId: periodId }
    )
    if (!evaluation) return false
    if (!isConductSubject(dao, material) && !evaluation.getString("calificacion_general_id")) return false
    var criteria = criteriaMap(dao, material.getId())
    var submitted = findByFilter(
      dao,
      "evaluaciones_criterios",
      "evaluacion_materia_id = {:evaluationId}",
      "",
      { evaluationId: evaluation.getId() }
    )
    var selected = {}
    submitted.forEach((item) => {
      if (item.getString("valor_escala_id")) selected[item.getString("criterio_id")] = true
    })
    return Object.keys(criteria).every((criterionId) => Boolean(selected[criterionId]))
  })
  var period = requireRecord(dao, "periodos", periodId)
  var closure = findFirstByFilter(
    dao,
    "cierres_periodo_alumno",
    "inscripcion_id = {:enrollmentId} && periodo_id = {:periodId}",
    { enrollmentId: enrollment.getId(), periodId: periodId }
  )
  var closureComplete = Boolean(closure) && (period.getInt("numero_periodo") !== 4 || Boolean(closure.getString("sintesis_conceptual_id")))
  return allMaterialsComplete && closureComplete
}

function gradebookCompleteness(dao, access) {
  var courseId = access.getString("curso_id")
  var periodId = access.getString("periodo_id")
  var materials = courseMaterials(dao, access)
  var enrollments = currentEnrollments(dao, access)
  var pending = []
  var pendingScopes = pendingEnrollmentScopes(dao, access)

  enrollments.forEach((enrollment) => {
    var missingMaterials = []
    materials.forEach((material) => {
      var evaluation = findFirstByFilter(
        dao,
        "evaluaciones_materia",
        "inscripcion_id = {:enrollmentId} && curso_materia_id = {:courseMaterialId} && periodo_id = {:periodId}",
        {
          enrollmentId: enrollment.getId(),
          courseMaterialId: material.getId(),
          periodId: periodId
        }
      )
      var complete = Boolean(evaluation)
      if (complete && !isConductSubject(dao, material)) {
        complete = Boolean(evaluation.getString("calificacion_general_id"))
      }
      if (complete) {
        var criteria = criteriaMap(dao, material.getId())
        var submitted = findByFilter(
          dao,
          "evaluaciones_criterios",
          "evaluacion_materia_id = {:evaluationId}",
          "",
          { evaluationId: evaluation.getId() }
        )
        var submittedMap = {}
        submitted.forEach((item) => {
          if (item.getString("valor_escala_id")) {
            submittedMap[item.getString("criterio_id")] = true
          }
        })
        complete = Object.keys(criteria).every((criterionId) => Boolean(submittedMap[criterionId]))
      }
      if (!complete) {
        var subject = requireRecord(dao, "materias", material.getString("materia_id"))
        missingMaterials.push(subject.getString("nombre"))
      }
    })

    var period = requireRecord(dao, "periodos", periodId)
    var closure = findFirstByFilter(
      dao,
      "cierres_periodo_alumno",
      "inscripcion_id = {:enrollmentId} && periodo_id = {:periodId}",
      { enrollmentId: enrollment.getId(), periodId: periodId }
    )
    var closureComplete = Boolean(closure) && (period.getInt("numero_periodo") !== 4 || Boolean(closure.getString("sintesis_conceptual_id")))
    if (missingMaterials.length > 0 || !closureComplete) {
      var student = requireRecord(dao, "alumnos", enrollment.getString("alumno_id"))
      pending.push({
        inscripcionId: enrollment.getId(),
        nombreCompleto: (student.getString("apellidos") + ", " + student.getString("nombres")).trim(),
        materiasPendientes: missingMaterials,
        cierrePendiente: !closureComplete
      })
    }
  })

  return {
    completa: enrollments.length > 0 && materials.length > 0 && pending.length === 0,
    totalAlumnos: enrollments.length,
    totalMaterias: materials.length,
    alumnosCompletos: enrollments.length - pending.length,
    pendientes: pending,
    cursadasPendientes: []
  }
}

function requireConfigurationReady(dao, course, period) {
  if (!configurationReady(dao, course, period)) {
    throw new BadRequestError("Completá la escala y los cinco criterios de cada materia antes de emitir el enlace.")
  }
}

function configurationReady(dao, course, period) {
  if (!course.getString("escala_id")) {
    return false
  }
  var access = {
    getString: (field) => field === "curso_id" ? course.getId() : period.getId()
  }
  var materials = courseMaterials(dao, access)
  if (materials.length === 0 || Object.keys(scaleValueMap(dao, access)).length === 0) {
    return false
  }
  return materials.every((material) => Object.keys(criteriaMap(dao, material.getId())).length === 5)
}

function gradebookCourses(dao) {
  var courses = findByFilter(dao, "cursos", "id != ''", "orden,nombre", {})
    .filter((course) => isGradebookCourse(dao, course))
  courses.sort((a, b) => {
    var orderA = a.getInt("orden") || 0
    var orderB = b.getInt("orden") || 0
    if (orderA !== orderB) return orderA - orderB
    return a.getString("nombre").localeCompare(b.getString("nombre"))
  })
  return courses
}

function staffStages(c) {
  noStore(c)
  var response
  $app.dao().runInTransaction((txDao) => {
    var period = requireRecord(txDao, "periodos", c.pathParam("periodoId"))
    var courses = gradebookCourses(txDao)
    response = courses.map((course) => {
      var workflow = findWorkflow(txDao, course.getId(), period.getId())
      var token = findFirstByFilter(
        txDao,
        "tokens_acceso_docente",
        "curso_id = {:courseId} && periodo_id = {:periodId}",
        { courseId: course.getId(), periodId: period.getId() }
      )
      var stage = "PENDIENTE_CONFIGURACION"
      var approvals = []
      var approvedCount = 0
      if (!workflow) {
        if (configurationReady(txDao, course, period)) stage = "PENDIENTE_EMISION"
      } else if (workflow.getString("estado") === "BORRADOR_DOCENTE") {
        stage = token ? "CARGA_DOCENTE" : "CARGA_PAUSADA"
      } else {
        approvals = findByFilter(
          txDao,
          "visados_boletin",
          "instancia_id = {:workflowId}",
          "",
          { workflowId: workflow.getId() }
        )
        approvedCount = approvals.filter((approval) => approval.getString("estado") === "VISADO").length
        stage = approvals.length > 0 && approvedCount === approvals.length && missingReviewEnrollments(txDao, workflow, approvals).length === 0
          ? "LISTO_PARA_PDF"
          : "REVISION_DIRECTIVA"
      }
      return {
        cursoId: course.getId(),
        cursoNombre: course.getString("nombre"),
        inscripcionesEvaluables: courseEnrollments(txDao, course.getId(), period.getString("ciclo_id")).filter((enrollment) => enrollmentParticipates(enrollment, period.getInt("numero_periodo"))).map((enrollment) => enrollment.getId()),
        cursadasPendientes: pendingEnrollmentScopes(txDao, { getString: (field) => field === "curso_id" ? course.getId() : period.getId() }),
        etapa: stage,
        revision: workflow ? workflow.getInt("revision") : null,
        totalBoletines: approvals.length,
        visados: approvedCount,
        tokenDocente: token ? Object.assign(tokenDto(token), { tokenPrefijo: token.getString("token_prefijo") }) : null
      }
    })
  })
  return c.json(200, { cursos: response })
}

function staffProgress(c) {
  noStore(c)
  var periodIdParam = c.pathParam("periodoId")
  var response
  $app.dao().runInTransaction((txDao) => {
    var period = requireRecord(txDao, "periodos", periodIdParam)
    var cycleId = period.getString("ciclo_id")
    var periodId = period.getId()
    var periodNumber = period.getInt("numero_periodo")
    var courses = gradebookCourses(txDao)

    var materialRows = arrayOf(new DynamicModel({
      id: "",
      curso_id: "",
      materia_nombre: ""
    }))
    txDao.db().newQuery(
      "SELECT cm.id AS id, cm.curso_id AS curso_id, COALESCE(m.nombre, '') AS materia_nombre " +
      "FROM curso_materias cm " +
      "LEFT JOIN materias m ON m.id = cm.materia_id " +
      "WHERE cm.ciclo_id = {:cycleId}"
    ).bind({ cycleId: cycleId }).all(materialRows)

    var courseMaterialsMap = {}
    var conductMaterialMap = {}
    materialRows.forEach((row) => {
      if (!courseMaterialsMap[row.curso_id]) {
        courseMaterialsMap[row.curso_id] = []
      }
      courseMaterialsMap[row.curso_id].push(row.id)
      conductMaterialMap[row.id] = isConductSubjectName(row.materia_nombre)
    })

    var criteriaCountRows = arrayOf(new DynamicModel({
      curso_materia_id: "",
      total: 0
    }))
    txDao.db().newQuery(
      "SELECT ce.curso_materia_id AS curso_materia_id, COUNT(*) AS total " +
      "FROM criterios_evaluacion ce " +
      "INNER JOIN curso_materias cm ON cm.id = ce.curso_materia_id " +
      "WHERE cm.ciclo_id = {:cycleId} " +
      "GROUP BY ce.curso_materia_id"
    ).bind({ cycleId: cycleId }).all(criteriaCountRows)

    var criteriaCountMap = {}
    criteriaCountRows.forEach((row) => {
      criteriaCountMap[row.curso_materia_id] = Number(row.total) || 0
    })

    var evalCriteriaRows = arrayOf(new DynamicModel({
      evaluacion_materia_id: "",
      total: 0
    }))
    txDao.db().newQuery(
      "SELECT ec.evaluacion_materia_id AS evaluacion_materia_id, COUNT(DISTINCT ec.criterio_id) AS total " +
      "FROM evaluaciones_criterios ec " +
      "INNER JOIN evaluaciones_materia em ON em.id = ec.evaluacion_materia_id " +
      "WHERE em.periodo_id = {:periodId} AND COALESCE(ec.valor_escala_id, '') != '' " +
      "GROUP BY ec.evaluacion_materia_id"
    ).bind({ periodId: periodId }).all(evalCriteriaRows)

    var evalCriteriaCountMap = {}
    evalCriteriaRows.forEach((row) => {
      evalCriteriaCountMap[row.evaluacion_materia_id] = Number(row.total) || 0
    })

    var evalRows = arrayOf(new DynamicModel({
      id: "",
      inscripcion_id: "",
      curso_materia_id: "",
      calificacion_general_id: ""
    }))
    txDao.db().newQuery(
      "SELECT id, inscripcion_id, curso_materia_id, COALESCE(calificacion_general_id, '') AS calificacion_general_id " +
      "FROM evaluaciones_materia " +
      "WHERE periodo_id = {:periodId}"
    ).bind({ periodId: periodId }).all(evalRows)

    var completeByEnrollment = {}
    evalRows.forEach((row) => {
      var totalCriteria = criteriaCountMap[row.curso_materia_id] || 0
      var evaluatedCriteria = evalCriteriaCountMap[row.id] || 0
      var hasAllCriteria = totalCriteria === 0 || evaluatedCriteria >= totalCriteria
      var isConduct = Boolean(conductMaterialMap[row.curso_materia_id])
      var complete = isConduct ? hasAllCriteria : (Boolean(row.calificacion_general_id) && hasAllCriteria)
      if (!completeByEnrollment[row.inscripcion_id]) {
        completeByEnrollment[row.inscripcion_id] = {}
      }
      completeByEnrollment[row.inscripcion_id][row.curso_materia_id] = complete
    })

    var closureRows = arrayOf(new DynamicModel({
      inscripcion_id: "",
      sintesis_conceptual_id: ""
    }))
    txDao.db().newQuery(
      "SELECT inscripcion_id, COALESCE(sintesis_conceptual_id, '') AS sintesis_conceptual_id " +
      "FROM cierres_periodo_alumno " +
      "WHERE periodo_id = {:periodId}"
    ).bind({ periodId: periodId }).all(closureRows)

    var closuresByEnrollment = {}
    closureRows.forEach((row) => {
      if (periodNumber === 4) {
        closuresByEnrollment[row.inscripcion_id] = Boolean(row.sintesis_conceptual_id)
      } else {
        closuresByEnrollment[row.inscripcion_id] = true
      }
    })

    response = courses.map((course) => {
      var enrollments = courseEnrollments(txDao, course.getId(), cycleId)
        .filter((enrollment) => enrollmentParticipates(enrollment, periodNumber))
      var materialIds = courseMaterialsMap[course.getId()] || []
      var totalMaterials = materialIds.length
      var completeCount = 0
      var inProgressCount = 0
      var notStartedCount = 0

      enrollments.forEach((enrollment) => {
        var enrollmentId = enrollment.getId()
        var enrollmentMaterials = completeByEnrollment[enrollmentId] || {}
        var hasClosure = Boolean(closuresByEnrollment[enrollmentId])
        var completeMaterials = 0

        materialIds.forEach((materialId) => {
          if (enrollmentMaterials[materialId]) {
            completeMaterials += 1
          }
        })

        if (totalMaterials > 0 && completeMaterials === totalMaterials && hasClosure) {
          completeCount += 1
        } else if (completeMaterials > 0 || hasClosure) {
          inProgressCount += 1
        } else {
          notStartedCount += 1
        }
      })

      var totalAlumnos = enrollments.length
      var percentage = totalAlumnos > 0 ? Math.round((completeCount / totalAlumnos) * 100) : 0

      return {
        cursoId: course.getId(),
        totalAlumnos: totalAlumnos,
        alumnosCompletos: completeCount,
        alumnosEnProgreso: inProgressCount,
        alumnosSinIniciar: notStartedCount,
        porcentaje: percentage
      }
    })
  })
  return c.json(200, { periodoId: periodIdParam, cursos: response })
}

function context(c) {
  var access = requireAccess(c)
  var dao = $app.dao()
  var workflow = requireDraftWorkflow(dao, access)
  var course = requireRecord(dao, "cursos", access.getString("curso_id"))
  var period = requireRecord(dao, "periodos", access.getString("periodo_id"))
  var materials = courseMaterials(dao, access)
  var valuesById = scaleValueMap(dao, access)
  var values = Object.keys(valuesById).map((id) => valuesById[id])
  var enrollments = currentEnrollments(dao, access)

  var students = enrollments.map((enrollment) => {
    var student = requireRecord(dao, "alumnos", enrollment.getString("alumno_id"))
    return {
      inscripcionId: enrollment.getId(),
      numeroOrden: enrollment.getInt("numero_orden") || null,
      apellidos: student.getString("apellidos"),
      nombres: student.getString("nombres"),
      nombreCompleto: (student.getString("apellidos") + ", " + student.getString("nombres")).trim()
    }
  })

  var criteria = {}
  materials.forEach((material) => {
    var materialCriteria = criteriaMap(dao, material.getId())
    criteria[material.getId()] = Object.keys(materialCriteria).map((id) => {
      var record = materialCriteria[id]
      return {
        id: record.getId(),
        cursoMateriaId: record.getString("curso_materia_id"),
        nombre: record.getString("nombre"),
        ordenVisual: record.getInt("orden_visual")
      }
    })
  })

  return c.json(200, {
    acceso: tokenDto(access),
    instancia: workflowDto(workflow),
    curso: {
      id: course.getId(),
      nombre: course.getString("nombre"),
      turno: course.getString("turno"),
      escalaId: course.getString("escala_id")
    },
    periodo: {
      id: period.getId(),
      nombre: period.getString("nombre"),
      numeroPeriodo: period.getInt("numero_periodo")
    },
    materias: materials.map((record) => materialDto(dao, record)),
    criterios: criteria,
    valoresEscala: values.map((record) => ({
      id: record.getId(),
      escalaId: record.getString("escala_id"),
      etiqueta: record.getString("etiqueta"),
      pesoNumerico: record.getInt("peso_numerico"),
      ordenVisual: record.getInt("orden_visual")
    })),
    alumnos: students,
    cursadasPendientes: pendingEnrollmentScopes(dao, access)
  })
}

function studentSnapshot(dao, access, enrollment) {
  var periodId = access.getString("periodo_id")
  var period = requireRecord(dao, "periodos", periodId)
  var currentTerm = period.getInt("numero_periodo")
  var firstTerm = firstEvaluableTerm(enrollment)
  var materials = allowedMaterialMap(dao, access)
  var evaluations = findByFilter(
    dao,
    "evaluaciones_materia",
    "inscripcion_id = {:enrollmentId} && periodo_id = {:periodId}",
    "",
    { enrollmentId: enrollment.getId(), periodId: periodId }
  ).filter((record) => Boolean(materials[record.getString("curso_materia_id")]))

  var evaluationDtos = evaluations.map((evaluation) => {
    var criteria = findByFilter(
      dao,
      "evaluaciones_criterios",
      "evaluacion_materia_id = {:evaluationId}",
      "",
      { evaluationId: evaluation.getId() }
    )
    return {
      id: evaluation.getId(),
      cursoMateriaId: evaluation.getString("curso_materia_id"),
      ppi: evaluation.getBool("ppi"),
      calificacionGeneralId: evaluation.getString("calificacion_general_id") || null,
      criterios: criteria.map((record) => ({
        criterioId: record.getString("criterio_id"),
        valorEscalaId: record.getString("valor_escala_id")
      }))
    }
  })

  var historialBimestres = []
  if (currentTerm > 1) {
    var priorPeriods = findByFilter(
      dao,
      "periodos",
      "ciclo_id = {:cycleId} && numero_periodo < {:currentTerm}",
      "numero_periodo",
      { cycleId: period.getString("ciclo_id"), currentTerm: currentTerm }
    )
    priorPeriods.forEach((priorPeriod) => {
      var priorTerm = priorPeriod.getInt("numero_periodo")
      if (priorTerm < firstTerm) return
      var priorEvals = findByFilter(
        dao,
        "evaluaciones_materia",
        "inscripcion_id = {:enrollmentId} && periodo_id = {:priorPeriodId}",
        "",
        { enrollmentId: enrollment.getId(), priorPeriodId: priorPeriod.getId() }
      ).filter((record) => Boolean(materials[record.getString("curso_materia_id")]))
      if (priorEvals.length === 0) return
      var priorEvalDtos = priorEvals.map((evaluation) => {
        var criteria = findByFilter(
          dao,
          "evaluaciones_criterios",
          "evaluacion_materia_id = {:evaluationId}",
          "",
          { evaluationId: evaluation.getId() }
        )
        return {
          cursoMateriaId: evaluation.getString("curso_materia_id"),
          ppi: evaluation.getBool("ppi"),
          calificacionGeneralId: evaluation.getString("calificacion_general_id") || null,
          criterios: criteria.map((record) => ({
            criterioId: record.getString("criterio_id"),
            valorEscalaId: record.getString("valor_escala_id")
          }))
        }
      })
      historialBimestres.push({
        bimestre: priorTerm,
        periodoId: priorPeriod.getId(),
        periodoNombre: priorPeriod.getString("nombre"),
        evaluaciones: priorEvalDtos
      })
    })
  }

  var closure = null
  var closureRecord = findFirstByFilter(
    dao,
    "cierres_periodo_alumno",
    "inscripcion_id = {:enrollmentId} && periodo_id = {:periodId}",
    { enrollmentId: enrollment.getId(), periodId: periodId }
  )
  if (closureRecord) {
    closure = {
      id: closureRecord.getId(),
      asistencias: closureRecord.getInt("asistencias"),
      inasistencias: closureRecord.getInt("inasistencias"),
      llegadasTarde: closureRecord.getInt("llegadas_tarde"),
      observaciones: closureRecord.getString("observaciones"),
      sintesisConceptualId: closureRecord.getString("sintesis_conceptual_id") || ""
    }
  }

  return {
    bimestreApoyos: firstTerm,
    evaluaciones: evaluationDtos,
    historialBimestres: historialBimestres,
    cierre: closure,
    apoyos: {
      promocionoConAcompanamiento: enrollment.getString("promociono_con_acompanamiento") || "-",
      poseeApoyos: enrollment.getString("posee_apoyos") || "-",
      cualesApoyos: enrollment.getString("cuales_apoyos")
    }
  }
}

function student(c) {
  var access = requireAccess(c)
  var dao = $app.dao()
  requireDraftWorkflow(dao, access)
  var enrollment = requireEnrollment(dao, access, c.pathParam("inscripcionId"))
  return c.json(200, studentSnapshot(dao, access, enrollment))
}

function stringValue(value, maxLength) {
  if (typeof value !== "string") return ""
  return value.trim().slice(0, maxLength)
}

function boundedInteger(value, maximum) {
  var number = Number(value)
  if (!isFinite(number) || number < 0 || number > maximum || Math.floor(number) !== number) {
    throw new BadRequestError("Se recibió un valor numérico fuera de rango.")
  }
  return number
}

function saveEvaluation(txDao, access, enrollment, input, materials, values) {
  var courseMaterialId = stringValue(input.cursoMateriaId, 15)
  var material = materials[courseMaterialId]
  if (!material) {
    throw new ForbiddenError("Una materia no pertenece al alcance de este enlace.")
  }

  var generalValueId = stringValue(input.calificacionGeneralId, 15)
  if (generalValueId && !values[generalValueId]) {
    throw new BadRequestError("La calificación general no pertenece a la escala del curso.")
  }

  var allowedCriteria = criteriaMap(txDao, courseMaterialId)
  var submittedCriteria = Array.isArray(input.criterios) ? input.criterios : []
  if (submittedCriteria.length > 30) {
    throw new BadRequestError("Se recibieron demasiados criterios de evaluación.")
  }

  var normalizedCriteria = submittedCriteria.map((item) => {
    var criterionId = stringValue(item.criterioId, 15)
    var valueId = stringValue(item.valorEscalaId, 15)
    if (!allowedCriteria[criterionId] || !values[valueId]) {
      throw new BadRequestError("Un criterio o valor no pertenece a la planilla habilitada.")
    }
    return { criterioId: criterionId, valorEscalaId: valueId }
  })

  if (!isConductSubject(txDao, material) && !generalValueId) {
    throw new BadRequestError("La calificación general es obligatoria.")
  }

  var submittedCriterionMap = {}
  normalizedCriteria.forEach((item) => {
    submittedCriterionMap[item.criterioId] = true
  })
  if (Object.keys(allowedCriteria).some((criterionId) => !submittedCriterionMap[criterionId])) {
    throw new BadRequestError("Todos los criterios de evaluación son obligatorios.")
  }

  var periodId = access.getString("periodo_id")
  var evaluation = findFirstByFilter(
    txDao,
    "evaluaciones_materia",
    "inscripcion_id = {:enrollmentId} && curso_materia_id = {:courseMaterialId} && periodo_id = {:periodId}",
    { enrollmentId: enrollment.getId(), courseMaterialId: courseMaterialId, periodId: periodId }
  )
  if (!evaluation) {
    evaluation = new Record(txDao.findCollectionByNameOrId("evaluaciones_materia"))
    evaluation.set("inscripcion_id", enrollment.getId())
    evaluation.set("curso_materia_id", courseMaterialId)
    evaluation.set("periodo_id", periodId)
  }
  evaluation.set("ppi", Boolean(input.ppi))
  evaluation.set("calificacion_general_id", generalValueId)
  txDao.saveRecord(evaluation)

  var existing = findByFilter(
    txDao,
    "evaluaciones_criterios",
    "evaluacion_materia_id = {:evaluationId}",
    "",
    { evaluationId: evaluation.getId() }
  )
  var submittedMap = {}
  normalizedCriteria.forEach((item) => {
    submittedMap[item.criterioId] = item.valorEscalaId
  })

  existing.forEach((record) => {
    var criterionId = record.getString("criterio_id")
    if (!submittedMap[criterionId]) {
      txDao.deleteRecord(record)
    }
  })

  normalizedCriteria.forEach((item) => {
    var record = existing.find((candidate) => candidate.getString("criterio_id") === item.criterioId)
    if (!record) {
      record = new Record(txDao.findCollectionByNameOrId("evaluaciones_criterios"))
      record.set("evaluacion_materia_id", evaluation.getId())
      record.set("criterio_id", item.criterioId)
    }
    record.set("valor_escala_id", item.valorEscalaId)
    txDao.saveRecord(record)
  })
}

function saveClosure(txDao, access, enrollment, input) {
  var periodId = access.getString("periodo_id")
  var period = requireRecord(txDao, "periodos", periodId)
  var periodNumber = period.getInt("numero_periodo")
  var record = findFirstByFilter(
    txDao,
    "cierres_periodo_alumno",
    "inscripcion_id = {:enrollmentId} && periodo_id = {:periodId}",
    { enrollmentId: enrollment.getId(), periodId: periodId }
  )
  var isNew = !record
  if (!record) {
    record = new Record(txDao.findCollectionByNameOrId("cierres_periodo_alumno"))
    record.set("inscripcion_id", enrollment.getId())
    record.set("periodo_id", periodId)
  }
  if (periodNumber === 4) {
    var sintesisId = stringValue(input.sintesisConceptualId, 15)
    if (!sintesisId) {
      throw new BadRequestError("La Síntesis Conceptual es obligatoria en el 4.° bimestre.")
    }
    var values = scaleValueMap(txDao, access)
    var scaleRecord = values[sintesisId]
    if (!scaleRecord) {
      throw new BadRequestError("La Síntesis Conceptual seleccionada no pertenece a la escala del curso.")
    }
    if (isNoCorrespondeScaleLabel(scaleRecord.getString("etiqueta"))) {
      throw new BadRequestError("La Síntesis Conceptual no admite la calificación No corresponde.")
    }
    record.set("sintesis_conceptual_id", sintesisId)
    if (isNew) {
      record.set("asistencias", 0)
      record.set("inasistencias", 0)
      record.set("llegadas_tarde", 0)
    }
  } else {
    record.set("asistencias", boundedInteger(input.asistencias, 180))
    record.set("inasistencias", boundedInteger(input.inasistencias, 180))
    record.set("llegadas_tarde", boundedInteger(input.llegadasTarde, 180))
  }
  record.set("observaciones", stringValue(input.observaciones, 300))
  txDao.saveRecord(record)
}

function saveSupport(txDao, access, enrollment, input) {
  var support = stringValue(input.poseeApoyos, 2) || "-"
  if (["SI", "NO", "-"].indexOf(support) === -1) {
    throw new BadRequestError("El estado de apoyos no es válido.")
  }
  var periodNumber = requireRecord(txDao, "periodos", access.getString("periodo_id")).getInt("numero_periodo")
  if (periodNumber === firstEvaluableTerm(enrollment) && support === "-") support = "NO"
  var supportDetail = support === "SI" ? stringValue(input.cualesApoyos, 1000) : ""
  if (support === "SI" && !supportDetail) {
    throw new BadRequestError("El detalle de los apoyos es obligatorio.")
  }
  enrollment.set("posee_apoyos", support)
  enrollment.set("cuales_apoyos", supportDetail)
  txDao.saveRecord(enrollment)
}

function applySupportDefaults(txDao, access) {
  var period = requireRecord(txDao, "periodos", access.getString("periodo_id"))
  var periodNumber = period.getInt("numero_periodo")

  var enrollments = currentEnrollments(txDao, access)

  enrollments.forEach((enrollment) => {
    if (periodNumber === firstEvaluableTerm(enrollment) && ["SI", "NO"].indexOf(enrollment.getString("posee_apoyos")) === -1) {
      enrollment.set("posee_apoyos", "NO")
      enrollment.set("cuales_apoyos", "")
      txDao.saveRecord(enrollment)
    }
  })
}

function saveStudent(c) {
  var access = requireAccess(c)
  var dao = $app.dao()
  var enrollmentId = c.pathParam("inscripcionId")
  requireEnrollment(dao, access, enrollmentId)

  var body = new DynamicModel({ materias: [], cierre: {}, apoyos: {} })
  c.bind(body)
  var data = JSON.parse(JSON.stringify(body))
  var evaluations = Array.isArray(data.materias) ? data.materias : []
  if (evaluations.length > 20) {
    throw new BadRequestError("Se recibieron demasiadas materias.")
  }

  $app.dao().runInTransaction((txDao) => {
    var transactionalAccess = validateAccessRecord(
      requireRecord(txDao, "tokens_acceso_docente", access.getId())
    )
    var transactionalEnrollment = requireEnrollment(txDao, transactionalAccess, enrollmentId)
    var workflow = requireDraftWorkflow(txDao, transactionalAccess)
    var materials = allowedMaterialMap(txDao, transactionalAccess)
    var values = scaleValueMap(txDao, transactionalAccess)
    evaluations.forEach((input) => saveEvaluation(txDao, transactionalAccess, transactionalEnrollment, input, materials, values))
    if (data.cierre && Object.keys(data.cierre).length > 0) {
      saveClosure(txDao, transactionalAccess, transactionalEnrollment, data.cierre)
    }
    if (data.apoyos && Object.keys(data.apoyos).length > 0) {
      saveSupport(txDao, transactionalAccess, transactionalEnrollment, data.apoyos)
    }
    workflow.set("revision", workflow.getInt("revision") + 1)
    txDao.saveRecord(workflow)
  })

  return student(c)
}

function staffWorkflow(c) {
  noStore(c)
  var dao = $app.dao()
  var course = requireGradebookCourse(dao, c.pathParam("cursoId"))
  var period = requireRecord(dao, "periodos", c.pathParam("periodoId"))
  var workflow = findWorkflow(dao, course.getId(), period.getId())
  return c.json(200, { instancia: workflow ? workflowDto(workflow) : null })
}

function documentGuardians(dao, studentId) {
  var guardians = findByFilter(dao, "alumno_responable", "alumno_id = {:id}", "id", { id: studentId }).map((link) => {
    var guardian = requireRecord(dao, "responsables", link.getString("responsable_id"))
    return { id: guardian.getId(), apellidos: guardian.getString("apellidos"), nombres: guardian.getString("nombres"), vinculo: link.getString("vinculo"), telefono: guardian.getString("telefono") }
  })
  return guardians.filter((guardian, index) => guardians.findIndex((candidate) => candidate.id === guardian.id) === index)
}

function documentPreparation(dao, enrollment, period, student) {
  var guardians = documentGuardians(dao, student.getId())
  var cutoff = period.getInt("numero_periodo")
  var issues = documentDataIssues(student, guardians.length === 1 ? guardians[0] : null, enrollment, cutoff)
  if (cutoff === 4) {
    var finalAttendance = require("./finalAttendance.js").getStudentFinalAttendance(dao, enrollment, period)
    if (!finalAttendance) {
      issues.push({
        campo: "asistenciasB4",
        mensaje: "Completar y entregar las asistencias finales de 4.° bimestre en la pestaña Asistencias finales.",
        origen: "asistencias_b4",
        bimestre: 4
      })
    }
  }
  return { completa: issues.length === 0, alumnoId: student.getId(), faltantes: issues }
}

var TEMP_2026_NO_PRIOR_SCHOOL_EXEMPT_ENROLLMENT_IDS = ["6ct1wzjb1lw0zwl"]

function documentDataIssues(student, guardian, enrollment, cutoff) {
  var issues = []
  var hasText = (value) => typeof value === "string" && value.trim() !== "" && !/^-+$/.test(value.trim())
  var required = (value, field, message, source, term) => {
    if (!hasText(value)) issues.push({ campo: field, mensaje: message, origen: source, bimestre: term || null })
  }
  required(student.getString("apellidos"), "alumno.apellidos", "Completar el apellido del alumno en su ficha.", "alumno")
  required(student.getString("nombres"), "alumno.nombres", "Completar el nombre del alumno en su ficha.", "alumno")
  required(student.getString("dni"), "alumno.dni", "Completar el DNI del alumno en su ficha.", "alumno")
  if (guardian) {
    required(guardian.apellidos, "responsable.apellidos", "Completar el apellido del responsable vinculado.", "responsable")
    required(guardian.nombres, "responsable.nombres", "Completar el nombre del responsable vinculado.", "responsable")
  } else {
    issues.push({ campo: "responsable.vinculo", mensaje: "El alumno debe tener exactamente un tutor vinculado. Revisar los vínculos en su ficha.", origen: "responsable", bimestre: null })
  }
  var firstTerm = firstEvaluableTerm(enrollment)
  var support = enrollment.getString("posee_apoyos")
  if (["SI", "NO"].indexOf(support) === -1) {
    issues.push({ campo: "apoyos.poseeApoyos", mensaje: "Indicar si posee apoyos en Integración Escolar del primer bimestre evaluable.", origen: "apoyos", bimestre: firstTerm })
  } else if (support === "SI") {
    required(enrollment.getString("cuales_apoyos"), "apoyos.cualesApoyos", "Completar cuáles son los apoyos en Integración Escolar del primer bimestre evaluable.", "apoyos", firstTerm)
  }
  var desde = (enrollment.getInt ? enrollment.getInt("bimestre_desde") : 1) || 1
  var isLateEntry = Boolean(enrollment.getBool ? enrollment.getBool("es_alta_tardia") : false) || desde > 1
  if (isLateEntry) {
    var enrollmentId = enrollment.getId ? enrollment.getId() : ""
    var isExemptFromPriorSchoolFor2026 = TEMP_2026_NO_PRIOR_SCHOOL_EXEMPT_ENROLLMENT_IDS.indexOf(enrollmentId) !== -1
    if (!isExemptFromPriorSchoolFor2026) {
      required(
        enrollment.getString("escuela_inicial"),
        "administrativo.escuelaInicial",
        "Completar la escuela en la que inició el año (Página 14) en 4. Evaluaciones.",
        "cursada"
      )
      required(
        enrollment.getString("fecha_ingreso_inicial"),
        "administrativo.fechaIngresoInicial",
        "Completar la fecha de ingreso en la escuela anterior (Página 14) en 4. Evaluaciones.",
        "cursada"
      )
      required(
        enrollment.getString("fecha_egreso_inicial"),
        "administrativo.fechaEgresoInicial",
        "Completar la fecha de egreso de la escuela anterior (Página 14) en 4. Evaluaciones.",
        "cursada"
      )
    }
    var lateTransfers = transferRecords(enrollment)
    var validEntryTransfer = lateTransfers.some(
      (item) => hasText(item.fecha) && hasText(item.causa) && hasText(item.escuelaDestino)
    )
    if (!validEntryTransfer) {
      issues.push({
        campo: "administrativo.cambiosEscuela",
        mensaje: "Completar el pase de ingreso (fecha, causa y escuela destino) en 4. Evaluaciones.",
        origen: "cursada",
        bimestre: null
      })
    }
  }
  return issues
}

function buildDocumentSnapshot(dao, enrollmentId, periodId) {
  var response
  var eligible = true
    var enrollment = requireRecord(dao, "inscripciones", enrollmentId)
    var period = requireRecord(dao, "periodos", periodId)
    var workflow = requireStaffWorkflow(dao, enrollment.getString("curso_id"), period.getId())
    requireApproval(dao, workflow, enrollment.getId())
    var eligibility = evaluatePdfEligibility(dao, enrollment, period)
    if (!eligibility.elegiblePorVisados) {
      eligible = false
      response = { message: "Los visados requeridos no están completos.", elegibilidadPdf: eligibility }
      return { status: 422, body: response }
    }
    var student = requireRecord(dao, "alumnos", enrollment.getString("alumno_id"))
    var course = requireRecord(dao, "cursos", enrollment.getString("curso_id"))
    var cycle = requireRecord(dao, "ciclos_lectivos", enrollment.getString("ciclo_id"))
    var materials = courseMaterials(dao, workflow).map((material) => {
      var result = materialDto(dao, material)
      result.formativa = isConductSubject(dao, material)
      result.criterios = findByFilter(dao, "criterios_evaluacion", "curso_materia_id = {:id}", "orden_visual,id", { id: material.getId() }).map((criterion) => ({ id: criterion.getId(), texto: criterion.getString("nombre"), orden: criterion.getInt("orden_visual") }))
      return result
    })
    var values = findByFilter(dao, "valores_escala", "escala_id = {:id}", "orden_visual,id", { id: course.getString("escala_id") }).map((value) => ({ id: value.getId(), etiqueta: value.getString("etiqueta"), pesoNumerico: value.getFloat("peso_numerico"), orden: value.getInt("orden_visual") }))
    var uniqueGuardians = documentGuardians(dao, student.getId())
    if (uniqueGuardians.length !== 1) {
      eligible = false
      response = { message: "El alumno debe tener exactamente un tutor vinculado.", codigo: "TUTOR_UNICO_REQUERIDO" }
      return { status: 422, body: response }
    }
    var cutoffNumber = period.getInt("numero_periodo")
    var missingData = documentDataIssues(student, uniqueGuardians[0], enrollment, cutoffNumber)
    var finalAttendanceB4 = null
    if (cutoffNumber === 4) {
      finalAttendanceB4 = require("./finalAttendance.js").getStudentFinalAttendance(dao, enrollment, period)
      if (!finalAttendanceB4) {
        missingData.push({
          campo: "asistenciasB4",
          mensaje: "Completar y entregar las asistencias finales de 4.° bimestre en la pestaña Asistencias finales.",
          origen: "asistencias_b4",
          bimestre: 4
        })
      }
    }
    if (missingData.length) {
      return { status: 422, body: {
        codigo: "DATOS_DOCUMENTALES_INCOMPLETOS",
        message: "Faltan datos para el PDF. " + missingData.map((issue) => issue.mensaje).join(" "),
        faltantes: missingData
      } }
    }
    var periods = eligibility.dependencias.map((dependency) => {
      var sourceWorkflow = findWorkflow(dao, course.getId(), dependency.periodoId)
      var snapshot = studentSnapshot(dao, sourceWorkflow, enrollment)
      snapshot.evaluaciones.sort((a, b) => a.cursoMateriaId.localeCompare(b.cursoMateriaId))
      snapshot.evaluaciones.forEach((evaluation) => evaluation.criterios.sort((a, b) => a.criterioId.localeCompare(b.criterioId)))
      var closurePayload = snapshot.cierre
      if (dependency.bimestre === 4 && closurePayload && finalAttendanceB4) {
        closurePayload = {
          id: closurePayload.id,
          asistencias: finalAttendanceB4.asistencias,
          inasistencias: finalAttendanceB4.inasistencias,
          llegadasTarde: finalAttendanceB4.llegadasTarde,
          observaciones: closurePayload.observaciones,
          sintesisConceptualId: closurePayload.sintesisConceptualId || ""
        }
      }
      return { bimestre: dependency.bimestre, periodoId: dependency.periodoId, evaluaciones: snapshot.evaluaciones, cierre: closurePayload }
    })
    var data = {
      versionContrato: 1,
      cursada: enrollmentScope(enrollment),
      inscripcionId: enrollment.getId(),
      ciclo: { id: cycle.getId(), ano: cycle.getInt("ano") },
      curso: { id: course.getId(), nombre: course.getString("nombre") },
      bimestreCorte: cutoffNumber,
      alumno: { apellidos: student.getString("apellidos"), nombres: student.getString("nombres"), dni: student.getString("dni") },
      responsable: uniqueGuardians[0],
      materias: materials,
      escala: values,
      periodos: periods,
      apoyos: {
        poseeApoyos: enrollment.getString("posee_apoyos"),
        cualesApoyos: enrollment.getString("cuales_apoyos"),
        promocionoConAcompanamiento: cutoffNumber === 4 ? "NO" : null
      },
      administrativo: {
        domicilio: "",
        telefono: "",
        escuelaInicial: enrollment.getString("escuela_inicial"),
        fechaIngresoInicial: enrollment.getString("fecha_ingreso_inicial"),
        fechaEgresoInicial: enrollment.getString("fecha_egreso_inicial"),
        cambiosEscuela: transferRecords(enrollment),
        cambioDomicilio: enrollment.getString("cambio_domicilio"),
        fechaIngreso: enrollment.getString("fecha_ingreso"),
        fechaEgreso: enrollment.getString("fecha_egreso")
      },
      dependencias: eligibility.dependencias,
      pendientesDeIntegracion: []
    }
    response = { datos: data, huella: $security.sha256(JSON.stringify(data)) }
  return { status: eligible ? 200 : 422, body: response }
}

function staffDocumentSnapshot(c) {
  noStore(c)
  var result
  $app.dao().runInTransaction((dao) => { result = buildDocumentSnapshot(dao, c.pathParam("inscripcionId"), c.queryParam("periodoId")) })
  return c.json(result.status, result.body)
}

function staffStudent(c) {
  noStore(c)
  var enrollmentId = c.pathParam("inscripcionId")
  var periodId = stringValue(c.queryParam("periodoId"), 15)
  var response
  $app.dao().runInTransaction((txDao) => {
    var enrollment = requireRecord(txDao, "inscripciones", enrollmentId)
    var period = requireRecord(txDao, "periodos", periodId)
    if (enrollment.getString("ciclo_id") !== period.getString("ciclo_id")) {
      throw new ForbiddenError("El alumno no pertenece al curso y ciclo seleccionados.")
    }
    var workflow = requireStaffWorkflow(txDao, enrollment.getString("curso_id"), period.getId())
    requireApproval(txDao, workflow, enrollmentId)
    response = studentSnapshot(txDao, workflow, enrollment)
    response.revision = workflow.getInt("revision")
  })
  return c.json(200, response)
}

function saveStaffStudent(c) {
  noStore(c)
  var enrollmentId = c.pathParam("inscripcionId")
  var body = new DynamicModel({ periodoId: "", expectedRevision: -1, materias: [], cierre: {}, apoyos: {} })
  c.bind(body)
  var data = JSON.parse(JSON.stringify(body))
  var periodId = stringValue(data.periodoId, 15)
  var expectedRevision = Number(data.expectedRevision)
  if (!isFinite(expectedRevision) || expectedRevision < 0 || Math.floor(expectedRevision) !== expectedRevision) {
    throw new BadRequestError("La revisión esperada de la planilla no es válida.")
  }
  var evaluations = Array.isArray(data.materias) ? data.materias : []
  if (evaluations.length > 20) {
    throw new BadRequestError("Se recibieron demasiadas materias.")
  }

  if (evaluations.length === 0 && (!data.cierre || Object.keys(data.cierre).length === 0) && (!data.apoyos || Object.keys(data.apoyos).length === 0)) {
    throw new BadRequestError("La corrección no contiene cambios.")
  }

  var response
  var conflictRevision = null
  $app.dao().runInTransaction((txDao) => {
    var enrollment = requireRecord(txDao, "inscripciones", enrollmentId)
    var courseId = enrollment.getString("curso_id")
    var period = requireRecord(txDao, "periodos", periodId)
    if (enrollment.getString("ciclo_id") !== period.getString("ciclo_id")) {
      throw new ForbiddenError("El alumno no pertenece al curso y ciclo seleccionados.")
    }
    var workflow = requireStaffWorkflow(txDao, courseId, period.getId())
    var approval = requireApproval(txDao, workflow, enrollmentId)
    if (workflow.getInt("revision") !== expectedRevision) {
      conflictRevision = workflow.getInt("revision")
      return
    }
    var materials = allowedMaterialMap(txDao, workflow)
    var values = scaleValueMap(txDao, workflow)
    evaluations.forEach((input) => saveEvaluation(txDao, workflow, enrollment, input, materials, values))
    if (data.cierre && Object.keys(data.cierre).length > 0) {
      saveClosure(txDao, workflow, enrollment, data.cierre)
    }
    if (data.apoyos && Object.keys(data.apoyos).length > 0) {
      saveSupport(txDao, workflow, enrollment, data.apoyos)
    }
    approval.set("generacion_visado", approval.getInt("generacion_visado") + 1)
    approval.set("revision_contenido", approval.getInt("revision_contenido") + 1)
    approval.set("estado", "PENDIENTE_REVISION")
    approval.set("revision_visada", null)
    approval.set("visado_at", "")
    approval.set("visado_por", "")
    txDao.saveRecord(approval)
    workflow.set("revision", workflow.getInt("revision") + 1)
    txDao.saveRecord(workflow)
    response = { instancia: workflowDto(workflow) }
  })

  if (conflictRevision !== null) {
    return c.json(409, {
      message: "La planilla fue modificada por otra sesión.",
      currentRevision: conflictRevision
    })
  }
  return c.json(200, response)
}

function submitPeriod(c) {
  var access = requireAccess(c)
  var status = 200
  var response

  $app.dao().runInTransaction((txDao) => {
    var transactionalAccess = validateAccessRecord(
      requireRecord(txDao, "tokens_acceso_docente", access.getId())
    )
    var workflow = requireDraftWorkflow(txDao, transactionalAccess)
    var completeness = gradebookCompleteness(txDao, transactionalAccess)
    if (!completeness.completa) {
      status = 422
      response = completeness
      return
    }

    applySupportDefaults(txDao, transactionalAccess)
    var enrollments = currentEnrollments(txDao, transactionalAccess)
    var approvalCollection = txDao.findCollectionByNameOrId("visados_boletin")
    enrollments.forEach((enrollment) => {
      var approval = new Record(approvalCollection)
      approval.set("instancia_id", workflow.getId())
      approval.set("inscripcion_id", enrollment.getId())
      approval.set("estado", "PENDIENTE_REVISION")
      approval.set("revision_contenido", 0)
      txDao.saveRecord(approval)
    })
    workflow.set("estado", "CONTROL_DIRECTIVO")
    workflow.set("revision", workflow.getInt("revision") + 1)
    workflow.set("enviado_at", new Date().toISOString())
    workflow.set("enviado_por", transactionalAccess.getString("docente_nombre"))
    txDao.saveRecord(workflow)
    deleteOtherTokens(
      txDao,
      transactionalAccess.getString("curso_id"),
      transactionalAccess.getString("periodo_id"),
      ""
    )
    response = {
      instancia: workflowDto(workflow),
      totalAlumnos: completeness.totalAlumnos,
      totalMaterias: completeness.totalMaterias
    }
  })

  return c.json(status, response)
}

function issue(c) {
  noStore(c)
  var body = new DynamicModel({
    cursoId: "",
    periodoId: "",
    materiaId: "",
    docenteNombre: ""
  })
  c.bind(body)
  var data = JSON.parse(JSON.stringify(body))
  var dao = $app.dao()
  var course = requireGradebookCourse(dao, stringValue(data.cursoId, 15))
  var period = requireRecord(dao, "periodos", stringValue(data.periodoId, 15))
  var teacherName = stringValue(data.docenteNombre, 120)

  if (!teacherName) {
    throw new BadRequestError("El nombre del docente es obligatorio.")
  }
  if (stringValue(data.materiaId, 15)) {
    throw new BadRequestError("Los enlaces docentes deben abarcar el curso completo.")
  }
  var response
  $app.dao().runInTransaction((txDao) => {
    requireGradebookCourse(txDao, course)
    requireConfigurationReady(txDao, course, period)
    ensureDraftWorkflow(txDao, course.getId(), period.getId())
    deleteOtherTokens(txDao, course.getId(), period.getId(), "")
    var record = new Record(txDao.findCollectionByNameOrId("tokens_acceso_docente"))
    var secret = assignSecret(record)
    record.set("curso_id", course.getId())
    record.set("periodo_id", period.getId())
    record.set("docente_nombre", teacherName)
    txDao.saveRecord(record)
    response = {
      enlace: tokenDto(record),
      tokenPrefijo: record.getString("token_prefijo"),
      secreto: secret
    }
  })

  return c.json(201, response)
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

function recover(c) {
  noStore(c)
  var record = requireRecord($app.dao(), "tokens_acceso_docente", c.pathParam("tokenId"))
  validateAccessRecord(record)
  requireDraftWorkflow($app.dao(), record)
  var cipherText = record.getString("token_cifrado")
  if (!cipherText) {
    throw new BadRequestError("Este enlace legado debe regenerarse una vez antes de poder copiarlo.")
  }
  var secret = $security.decrypt(cipherText, teacherLinkKey())
  if (typeof secret !== "string" || $security.sha256(secret) !== record.getString("token_hash")) {
    throw new InternalServerError("No se pudo recuperar el enlace docente.")
  }
  return c.json(200, {
    secreto: secret,
    tokenPrefijo: record.getString("token_prefijo")
  })
}

function rotate(c) {
  noStore(c)
  var response
  $app.dao().runInTransaction((txDao) => {
    var record = requireRecord(txDao, "tokens_acceso_docente", c.pathParam("tokenId"))
    if (record.getString("materia_id")) {
      throw new BadRequestError("El enlace por materia debe reemplazarse por uno de curso completo.")
    }
    requireDraftWorkflow(txDao, record)
    deleteOtherTokens(
      txDao,
      record.getString("curso_id"),
      record.getString("periodo_id"),
      record.getId()
    )
    var secret = assignSecret(record)
    txDao.saveRecord(record)
    response = {
      enlace: tokenDto(record),
      tokenPrefijo: record.getString("token_prefijo"),
      secreto: secret
    }
  })
  return c.json(200, response)
}

module.exports = {
  staffEnrollmentScope: staffEnrollmentScope,
  saveEnrollmentScope: saveEnrollmentScope,
  staffStudentEvaluations: staffStudentEvaluations,
  saveStudentEvaluations: saveStudentEvaluations,
  context: context,
  student: student,
  saveStudent: saveStudent,
  staffWorkflow: staffWorkflow,
  staffStudent: staffStudent,
  staffDocumentSnapshot: staffDocumentSnapshot,
  buildDocumentSnapshot: buildDocumentSnapshot,
  saveStaffStudent: saveStaffStudent,
  staffReview: staffReview,
  staffCourseRosterPreview: staffCourseRosterPreview,
  synchronizeReviewEnrollments: synchronizeReviewEnrollments,
  staffStages: staffStages,
  staffProgress: staffProgress,
  approveStudent: approveStudent,
  revokeStudentApproval: revokeStudentApproval,
  submitPeriod: submitPeriod,
  issue: issue,
  issueTeacherLink: issue,
  isGradebookCourse: isGradebookCourse,
  requireGradebookCourse: requireGradebookCourse,
  rotate: rotate,
  recover: recover
}
