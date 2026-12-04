# Contexto actual de Crecer y Ser

## Visado rápido desde la vista general del curso en Informes y Boletines — 4 de diciembre de 2026

Para aprovechar al máximo los indicadores de paneo general en revisión directiva (`UX-07`), se habilitó el visado y retiro de visado directamente desde cada tarjeta del listado de grado sin necesidad de abrir individualmente al alumno (100% frontend, reutilizando los gateways transaccionales existentes con concurrencia optimista):
- **Shell visual compartido Nivel 2 (`src/shared/components/ReviewStudentCard.tsx` + `.module.css`)**: reemplaza el marcado duplicado de tarjeta de alumno en Boletines e Informes por un `<article>` semántico con botones nativos independientes (sin botones anidados): la zona izquierda (orden, nombre y etiquetas con tooltips) y el botón `→` abren el detalle del alumno, mientras que la píldora `Sin visar` / `Visado` opera el visado directo.
- **Interacción rápida y segura**: visar un alumno completo/incorporado requiere **1 clic directo** (sin modal ni restricciones por sugerencias u ítems a observar); quitar el visado desde la tarjeta solicita confirmación mediante `Popconfirm` compacto de Ant Design. Los alumnos incompletos (`!completo` en Informes) o aún no incorporados (`Sin incorporar` en Boletines) conservan una insignia pasiva con tooltip explicativo.
- **Actualización inmediata sin parpadeo ni pérdida de filtro (`RevisionInformePage.tsx`, `RevisionCursoOverview.tsx`, `PlanillaCalificacionesPage.tsx`)**: tras la respuesta autoritativa de `POST .../visar` o `POST .../retirar-visado` (`{ instancia, visado|boletin }`), el cliente actualiza de inmediato la revisión local, los contadores y la etapa con guarda monotónica contra respuestas fuera de orden y revalidación silenciosa en segundo plano. En `PlanillaCalificacionesPage.tsx` se preserva montado `RevisionCursoOverview` durante recargas en segundo plano para no perder el filtro activo (`Todos` / `Con sugerencias` / `Pendientes de visado`) ni el scroll.

## Bifurcación de avisos PDF para la 2.ª etapa de asistencias de 4.° bimestre — 2 de diciembre de 2026

Esta mejora forma parte de la particularidad operativa del **4.° bimestre**, cuyo llenado docente se desglosa en **2 etapas** (1.ª etapa: calificaciones, criterios, síntesis conceptual y observaciones; 2.ª etapa: asistencias finales) debido a la falta de tiempo al finalizar las clases, permitiendo que Dirección adelante el visado académico apenas se entregan las notas sin esperar el cierre de asistencias:
- **Motivo operativo**: al reutilizar `preparacionDocumental.faltantes` para bloquear la emisión PDF hasta recibir las asistencias finales (`origen: "asistencias_b4"`), todos los alumnos de un curso entregado aparecían marcados con la alerta amarilla `Faltan datos para PDF`, eclipsando los faltantes documentales reales (DNI, datos de responsable, apoyos o pases de Alta Tardía).
- **Solución 100% frontend (sin cambios de backend ni despliegue en VPS)**: mediante el clasificador puro `classifyDocumentPreparation` (`src/modules/boletines/utils/documentReadiness.ts`), el panel directivo separa `origen === 'asistencias_b4'` del resto de los faltantes reales (`alumno`, `responsable`, `apoyos`, `cursada`), conservando intactos el bloqueo del botón de descarga y la guarda `422` del servidor:
  - **Listado del curso (`RevisionCursoOverview.tsx`)**: la insignia amarilla `Faltan datos para PDF` en cada tarjeta queda reservada exclusivamente para faltantes documentales reales. Cuando el curso tiene pendiente la 2.ª etapa de asistencias, se muestra un único banner informativo azul (`type="info"`) arriba del listado con acceso directo `Ir a Asistencias finales` (si solo faltan alumnos puntuales post-entrega, se agrega una etiqueta azul discreta `Falta asistencia final` únicamente en esos casos).
  - **Libreta del alumno (`DocumentReadinessAlert.tsx`)**: separa el `<Alert type="warning" title="Faltan datos para el PDF">` (solo datos de legajo/responsable/apoyos/pases) del aviso `<Alert type="info">` de 2.ª etapa pendiente (`PDF en espera de asistencias finales (2.ª etapa de 4.° bimestre)`), mostrando ambos de manera diferenciada si coinciden.
  - **Lote PDF del curso (`SharedBatchPdfModal.tsx` y `BatchDocumentModal.tsx`)**: incorpora el estado opcional y agnóstico de dominio `Pendiente de etapa` (`Falta 2.ª etapa (asistencias)` en azul, sin botón engañoso `Completar datos`), reservando `Revisar datos` únicamente para faltantes documentales reales y mostrando un aviso informativo superior con acceso a `Ir a Asistencias finales`.

## Observaciones PPI estructuradas en Informes de Maestras — 26 de noviembre de 2026

En paridad con Boletines (`UX-05` en `docs/ux-patterns-registry.md`), se reemplazó el texto libre de `Observaciones` en el portal docente de Informes (`/carga-informe`, `VistaInformePorAlumno.tsx`) por el control booleano `ObservacionPpiInformeToggle.tsx`:
- **Switch SI/NO con vista previa**: al activarlo redacta automáticamente la leyenda fija de respaldo PPI (*«Su situación de alumno se encuentra respaldada por un PPI que enmarca adaptaciones curriculares y de recursos, los cuales tienen como finalidad respetar los tiempos y favorecer los procesos de comprensión y ejecución de tareas.»*); al desactivarlo guarda vacío (`-` en el PDF).
- **Sin cambios de esquema y edición libre en Dirección**: persiste texto plano en `evaluaciones_informe.observaciones` y conserva el cuadro de texto libre para correcciones de Dirección en `/app/informes`.

## Adaptaciones de 4.° Bimestre y Observaciones PPI estructuradas — 25 de noviembre de 2026

Se incorporaron cinco ajustes operativos para el cierre del 4.° bimestre en producción y la estandarización de observaciones docentes en todos los bimestres:
- **Desdoble de asistencias de 4.° bimestre en 2 tiempos (`1793200000_added_fourth_term_closure_and_synthesis.js`, `pb_hooks/lib/finalAttendance.js`, `pb_hooks/final_attendance.pb.js`)**: en B4, `Asistencias`, `Inasistencias` y `Llegadas tarde` salen del formulario principal de calificaciones (`/carga`) y se gestionan en una entidad independiente (`instancias_asistencia_b4`, `tokens_acceso_asistencia_b4`, `asistencias_cierre_b4`) accesible desde la nueva pestaña **`Asistencias finales`** dentro de 4.° Bimestre (`/app/boletines/calificaciones?periodo=...&tab=asistencias`) y el portal público tabular **`/carga-asistencias`**. Completar, entregar o corregir asistencias finales **no retira los visados académicos** (`visados_boletin`), pero la instantánea y emisión PDF de B4 exigen que estén entregadas (`422 DATOS_DOCUMENTALES_INCOMPLETOS`, `origen: "asistencias_b4"`).
- **`Promocionó con acompañamiento` estático en `NO`**: retirado del formulario docente y directivo (`VistaPorAlumno.tsx`) y de las validaciones de `documentDataIssues`; `buildDocumentSnapshot` y `documentSnapshot.adapter.ts` emiten siempre `NO` en 4.° bimestre conservando el molde del boletín (`---` en B1–B3).
- **`Promovido/a a:` calculado automáticamente y `Permanece en: ---`**: en 4.° bimestre `documentSnapshot.adapter.ts` calcula el destino (`SEGUNDO GRADO` … `SÉPTIMO GRADO` / `NIVEL SECUNDARIO`), concatenando `, SEGÚN PPI QUE SE ADJUNTA` cuando `posee_apoyos === 'SI'`.
- **`Síntesis Conceptual` en formulario B4**: nuevo campo `cierres_periodo_alumno.sintesis_conceptual_id` (relación a `valores_escala`), obligatorio en 4.° bimestre con filtrado estricto de `No corresponde` en cliente y servidor, habilitando el render documental completo de B4 sin pendientes anuales.
- **Observaciones PPI estructuradas en `/carga` (B1–B4)**: en el portal docente se reemplaza el texto libre de `Observaciones` por `ObservacionPpiSelector` (tilde + selección múltiple de grados hasta el grado actual inclusive + vista previa en vivo), persistiendo texto plano en `cierres_periodo_alumno.observaciones` para compatibilidad total con B1–B3; Dirección conserva edición libre en revisión.

## Altas Tardías (A.T.) y Bajas Tempranas (B.T.) acopladas a la cursada y eliminación de `CursadaModal` — 25 de noviembre de 2026

Sobre la base de `4. Evaluaciones`, se reemplazó la edición libre sin restricciones por un modelo de **libertad guiada dentro de carriles** documentado en detalle en `docs/enrollment-exceptions-policy.md`:
- **Migración y esquema (`pb_migrations/1793100000_added_enrollment_late_entry_flag.js`)**: agrega el booleano protegido `es_alta_tardia` en `inscripciones` (por ciclo lectivo, para Primaria e Inicial), regulariza alumnos existentes con `bimestre_desde > 1` o exclusiones manuales previas en `nomina_informe_alumno` hacia `es_alta_tardia = true`, e incorpora `es_alta_tardia` a las reglas de bloqueo de escritura directa (`createRule`/`updateRule`).
- **Alta automática y candados transaccionales (`pb_hooks/teacher_access.pb.js`, `pb_hooks/lib/teacherAccess.js`)**: toda inscripción nueva nace `CONFIRMADA 1..4` mediante `onRecordBeforeCreateRequest`. `PUT /api/cys/directivo/inscripciones/:id/evaluaciones` unifica en una única transacción `esAltaTardia`, `boletines`, `informes`, `registrarBaja`, `fechaEgreso` y `datosAdministrativos` (Hoja 14), validando los 4 regímenes posibles (Ciclo completo bloqueado en `SÍ`; A.T. corta solo desde el inicio; Baja corta solo desde el final o `Sin cursada`; A.T.+Baja corta ambos extremos) y manteniendo bloqueos `409` sobre bimestres con datos e informes entregados antes de cualquier escritura.
- **UI unificada sin duplicación**:
  - `AlumnoFormModal` (Paso 2 en alta) expone el toggle explícito `¿Es Alta Tardía?` con configuración inicial opcional de bimestre de inicio e informes, manteniendo el desacoplamiento total respecto de `fecha_ingreso`.
  - `ParticipacionEvaluativaPanel` (`4. Evaluaciones`) incorpora el toggle de `Alta Tardía`, el bloqueo protector de switches para alumnos regulares de ciclo completo, la corrección de fecha de baja y el bloque colapsable de pases/datos administrativos (Hoja 14).
  - `DarDeBajaModal` fue reescrito como flujo dedicado (fecha de baja + corte de boletines + corte de informes + pase opcional) y se eliminó por completo el antiguo `CursadaModal` (`AlumnoDetailModal` y `DocumentReadinessAlert` ahora redirigen directamente a `4. Evaluaciones`).
- **Reglas documentales de Boletines PDF (`documentDataIssues`)**: para **A.T.** (`es_alta_tardia || bimestre_desde > 1`) se exigen los 6 campos de Página 14 (`escuela_inicial`, `fecha_ingreso_inicial`, `fecha_egreso_inicial` y pase completo `fecha`, `causa`, `escuelaDestino`) desde `4. Evaluaciones`, manteniendo `---` en celdas vacías. El tratamiento documental obligatorio de **B.T.** en PDF queda registrado como pendiente hasta contar con ejemplos reales, sin bloquear hoy la emisión de PDFs de alumnos dados de baja (el pase de salida permanece opcional).

## Participación evaluativa unificada en la ficha del alumno (`4. Evaluaciones`) y paridad de excluidos — 24 de noviembre de 2026

Para otorgar control manual total y comprensible al equipo directivo en el debut operativo de la aplicación (evitando reglas opacas dependientes de fechas de ingreso/egreso y eliminando botones invasivos de nómina en los tableros de progreso), se centralizó la participación evaluativa de **Boletines** e **Informes** en una sección dedicada dentro de la ficha de cada alumno:
- **Esquema y migración segura para producción (`pb_migrations/1793000000_added_report_evaluable_roster.js`)**: crea la colección protegida `nomina_informe_alumno` (`inscripcion_id`, `tipo_informe`, `evaluable`, índice único `idx_nomina_informe_alumno_scope`) y regulariza inscripciones heredadas en `cursada_estado = '' | 'PENDIENTE'` sin alterar registros ya `CONFIRMADA` o `SIN_CURSADA` en producción (activos pasan a `CONFIRMADA 1..4`; bajas con evidencia en B1–B3 conservan su rango exacto `min..max`; bajas sin evidencia pasan a `SIN_CURSADA`). Así se preserva el 100% del historial productivo B1–B3 de Boletines, asteriscos por ingreso tardío y pases de Hoja 14, mientras se elimina el bloqueo de *"cursadas por confirmar"*.
- **Gateway unificado (`pb_hooks/lib/teacherAccess.js`, `pb_hooks/lib/teacherReports.js`, `pb_hooks/teacher_access.pb.js`)**: expone `GET` y `PUT /api/cys/directivo/inscripciones/:inscripcionId/evaluaciones` (solo Dirección). En Primaria mapea los 4 switches consecutivos de Boletines sobre `inscripciones` (con bloqueo `409` sobre bimestres con notas/cierres/entregas) y las 3 instancias independientes de Informes en `nomina_informe_alumno` en cascada sobre todas las áreas especiales (con bloqueo `409` sobre instancias ya entregadas); en Nivel Inicial expone únicamente `CICLO_FINAL` en cascada sobre Educación Física, Inglés y Educación Musical. Ambos `staffReview` devuelven `alumnosExcluidos` para la vista directiva.
- **UX unificada (`ParticipacionEvaluativaPanel.tsx`, `AlumnoDetailModal.tsx`, `TableroInformesPage.tsx`, `MonitoreoProgresoPage.tsx`, `RevisionInformePage.tsx`, `RevisionCursoOverview.tsx`)**:
  - Nueva pestaña **`4. Evaluaciones`** en la ficha del alumno (`/app/alumnos`, con soporte de deep-link `?alumno=...&inscripcion=...&seccion=evaluaciones`).
  - Se removió por completo el control de nómina y *"cursadas por confirmar"* de ambos tableros de progreso y de los enlaces docentes; en su lugar, hacer clic sobre el grado/sala despliega *in situ* el componente compartido de solo lectura `CourseRosterExpandPanel` (`GET /api/cys/directivo/boletines/curso-nomina/:cursoId/:periodoId` y `GET /api/cys/directivo/informes/curso-nomina/:cicloId/:tipoInforme/:cursoId`) con incluidos (`Completo`/`Pendiente`), excluidos griseados al pie y enlace `Ficha` hacia `4. Evaluaciones`.
  - Los portales docentes (`/carga` y `/carga-informe`) toleran cambios de nómina realizados por Dirección con el enlace ya abierto: sincronizan silenciosamente al recuperar foco sin cambios pendientes, recargan la lista con aviso informativo ante `403` de alumno excluido (sin expulsar del enlace) y ante `422` por alumnos recién incorporados al intentar entregar.
  - En las vistas de revisión directiva por curso (tanto Boletines como Informes), los alumnos inscriptos no incluidos en la nómina aparecen agrupados al final en una sección griseada (sin sumar en totales ni porcentajes) con acceso directo `Ver en ficha`; los portales docentes (`/carga` y `/carga-informe`) muestran exclusivamente alumnos evaluables.

## Informes de Ciclo Final para Nivel Inicial (Jardín) — 23 de noviembre de 2026

Se habilitaron los Informes de Ciclo Final (`CICLO_FINAL`) para las dos salas de Nivel Inicial (**Sala de 2 y 3 años** y **Sala de 4 y 5 años**) en las 3 materias especiales aplicables (**Educación Física**, **Inglés** y **Educación Musical**), manteniendo bloqueados *Artes Visuales*, *Tecnología*, `PRIMER_CUATRIMESTRE`, `PRIMER_BIMESTRE`, Boletines y Asistencias Primaria para Jardín:
- **Migración y catálogo** (`pb_migrations/1792900000_added_kindergarten_final_report_templates.js`, registrada en `deploy/publish-pocketbase.ps1` y `deploy/apply-pocketbase-workflow.sh`): habilita `grado_desde = 0` / `grado_hasta = 0` en `plantillas_informe` y siembra `FINAL_ED_FISICA_INICIAL` (24 ítems, escala de 3 niveles, 1 hoja A4), `FINAL_INGLES_INICIAL` (18 ítems) y `FINAL_MUSICA_INICIAL` (16 ítems), compartidas entre ambas salas con Desempeño General conceptual (igual a 1.er Ciclo, sin números).
- **Gateways y snapshot PDF (`pb_hooks/lib/teacherReports.js`)**: resuelve plantillas por nivel y materia, ordena salas antes de grados mediante `orden`, emite `nivel: "INICIAL"`, `grado: "2 y 3 años" | "4 y 5 años"` y `turno: "J.C"` estático (preparado para futura lectura dinámica de `modalidad_jornada`), permite enlaces mágicos combinando salas y grados de una misma materia especial y ajusta los indicadores de semáforo para no aplicar heurísticas A–D sobre `FINAL_ED_FISICA_INICIAL`.
- **Plantilla A4 y UI (`src/modules/informes/`)**: `InformeDocument` muestra `SALA`, `TURNO: J.C`, `EDUCACIÓN INICIAL`, `E. Inicial` y aplica calibración compacta `.itemsTableDense` para grillas planas de 24 ítems en 1 hoja A4 con 10 mm de salvaguarda inferior; el tablero usa `KINDERGARTEN_PALETTE` y `GradeSetSelector` separa visualmente Nivel Inicial y Nivel Primario según la asignatura seleccionada. Verificado con `deploy/test-informes-inicial-http.cjs`, `deploy/test-informes-workflow-http.cjs`, `deploy/test-teacher-reports-migration.cjs`, Playwright A4, `npm run lint` y `npm run build`.

## Ayudas orientativas e historial de bimestres en Boletines — Noviembre de 2026

Se incorporaron ayudas poco intrusivas y no bloqueantes en el flujo de Boletines (sin migraciones de esquema, reutilizando `valores_escala.peso_numerico` y `periodos.numero_periodo`):
- **Referencia de bimestres anteriores (`pb_hooks/lib/teacherAccess.js`, `VistaPorAlumno.tsx`)**: `studentSnapshot` (compartido por `/carga` y `/app/boletines/calificaciones`) devuelve `historialBimestres` con las notas y el estado de `PPI` de bimestres anteriores evaluables del mismo ciclo (0 en B1, hasta 3 en B4). Se presentan como chips compactos abreviados (`B1 AL-7`, `B2 AV-8`, etc. con tooltip completo) junto a cada criterio y a la Calificación General, y chips de historial de `PPI` (`B1 Sí` / `B1 No`) en el encabezado de cada materia académica.
- **Sugerencias orientativas solo en revisión directiva (`staffReview`, `RevisionCursoOverview.tsx`, `VistaPorAlumno.tsx`)**: Excluyendo `Convivencia` y `Trabajo en el aula`, compara la Calificación General contra el promedio de los pesos numéricos de los 5 criterios (sugerencia cuando la diferencia es `>= 1` punto) y detecta cambios de `PPI` respecto del último bimestre anterior evaluado (`sugerenciasPpi`), mostrando insignias suaves en tono índigo (`<BulbOutlined />`). El tablero general de progreso (`MonitoreoProgresoPage.tsx`) permanece intacto; en la vista del curso (`RevisionCursoOverview.tsx`), `Visado` / `Sin visar` destaca en una columna derecha dedicada junto a un filtro rápido (`Todos`, `Con sugerencias`, `Pendientes de visado`). Dentro de la libreta directiva (`VistaPorAlumno.tsx`), una lamparita sutil junto al nombre del alumno indica al instante si hay sugerencias y permite saltar directamente con un clic (o desde un selector rápido si hay varias materias) a la tarjeta correspondiente con resaltado breve.

## Ayudas visuales orientativas para revisión directiva de Informes — Noviembre de 2026

Se incorporaron ayudas visuales puramente orientativas e informativas para la revisión directiva en `/app/informes` (aplicables a `CICLO_FINAL` y compatibles con todas las escalas, incluida `CONDUCTA_ESTANDAR_26` con polaridad inversa en ítems de conflicto):
- **Cálculo en servidor y vivo en cliente (`pb_hooks/lib/teacherReports.js`, `src/modules/informes/models/informe.model.ts`)**: `staffReview` y `computeLiveStudentSemaforo` calculan `semaforo` (`verde`, `amarillo`, `rojo`, `neutro`), detección de `«A»` aislado por ítem en Educación Física y sugerencias de disonancia entre ítems y Desempeño General (`NOTA_ALTA_CON_ROJOS`, `TODO_VERDE_NOTA_BAJA`, `MAYORIA_ROJA_NOTA_APROBADA`, `ITEM_A_AISLADO`), sin bloquear visados ni PDFs y sin exigir texto en `observaciones` (reservado a PPI y apoyo). `staffReview` resuelve además `templateDto(template, course)` para mostrar correctamente la escala de 1.er y 2.° Ciclo.
- **Presentación suave y jerarquía clara (`InformesVisualIndicators.tsx`, `RevisionInformePage.tsx`, `VistaInformePorAlumno.tsx`)**: El tablero general de grados (`TableroInformesPage.tsx`) conserva únicamente el seguimiento limpio de llenado y visado. En la vista por curso (`RevisionInformePage.tsx`), el estado `Visado` / `Sin visar` se destaca en una zona derecha dedicada e independiente de la fila de estadísticas académicas, que muestra el Desempeño General abreviado (`AL`, `AV`, `AV-9`, etc. con tooltip completo), semáforo compacto y sugerencias suaves (`<BulbOutlined />` en índigo pastel). Dentro del editor (`VistaInformePorAlumno.tsx` en modo `readOnly`), se ofrece semáforo por ítem, botón `Ver solo ítems a observar`, banner orientativo ante disonancias y mini-indicadores en el selector de alumnos.

## Optimización de carga, Realtime y caché SWR en tablero de Informes — Noviembre de 2026

Se optimizó el tablero directivo de seguimiento de informes (`TableroInformesPage.tsx`, `pb_hooks/lib/teacherReports.js`):
- **Eliminación de consultas N+1 y agregación SQLite en servidor (`staffStages`)**: `GET /api/cys/directivo/informes/etapas/:cicloId/:tipoInforme` precarga cursos, niveles, plantillas, ítems, instancias, enlaces, inscripciones del ciclo y alumnos con cursada pendiente, y calcula completitud y visados mediante agregación SQL en lote (`GROUP BY` sobre `respuestas_item_informe` unido a `evaluaciones_informe` e `items_plantilla_informe`, y lectura única de `visados_informe`).
- **Control de tormenta Realtime (`useInformesRealtime.ts`)**: Se retiró `respuestas_item_informe` de las suscripciones Realtime del tablero y revisión (cada guardado docente ya actualiza `evaluaciones_informe` e `instancias_informe` en la misma transacción) y se añadió debounce/maxWait junto con serialización de lecturas pendientes (`inFlight` / `dirty` / `pending` dot) y throttle de revalidación al recuperar foco o visibilidad.
- **Caché SWR en Zustand (`informesDashboardStore.ts`)**: El tablero conserva por `${cicloId}:${tipoInforme}` el último snapshot y la asignatura seleccionada (`selectedMateriaId`) con control secuencial monotónico (`latestRequestSeq`) para volver desde `Abrir informe` en 0 ms sin `<Spin>` bloqueante mientras revalida silenciosamente en segundo plano.

## Optimización de carga y caché SWR en tablero de Bimestres — Noviembre de 2026

Se optimizó el tablero directivo de seguimiento de boletines por bimestre (`MonitoreoProgresoPage.tsx`):
- **Cálculo agregado en PocketBase e índices SQLite** (`pb_migrations/1792700000_added_gradebook_progress_indexes.js`, `pb_hooks/lib/teacherAccess.js`): Se incorporó `GET /api/cys/directivo/progreso/:periodoId` con `Cache-Control: no-store` para resolver en SQLite los conteos de criterios, evaluaciones y cierres por período en lugar de iterar ~20+ consultas secuenciales desde el navegador, y se enriqueció `GET /api/cys/directivo/etapas/:periodoId` con `cursoNombre` y el resumen de `tokenDocente`.
- **Carga desacoplada en 2 etapas y SWR en Zustand** (`src/modules/boletines/store/gradebookDashboardStore.ts`): El tablero renderiza inmediatamente en frío apenas responde `/etapas/:periodoId` con placeholder de altura fija en `LLENADO` (`Actualizando progreso...`) hasta recibir `/progreso/:periodoId`, y conserva caché SWR por `periodoId` con `latestRequestSeq` para reingresos instantáneos desde `Abrir curso`.
- **Revalidación en vivo sin F5**: Se preservó la suscripción Realtime (`instancias_carga_boletin` y `tokens_acceso_docente` en `useGradebookRealtime.ts`), el botón manual, el cierre de modales y se sumó revalidación silenciosa en segundo plano al recuperar foco/visibilidad de la pestaña.

## Arquitectura unificada de PDFs y generación stateless en memoria — Noviembre de 2026

Se unificó la generación de PDFs en todo el sistema y se eliminó por completo el almacenamiento en disco de archivos PDF en el VPS de producción:
- **Desmantelamiento de persistencia de PDFs** (`pb_migrations/1792600000_removed_pdf_emissions_storage.js`): Se eliminaron definitivamente las colecciones `emisiones_boletin` y `emisiones_informe`, así como los hooks y endpoints de subida (`POST /emisiones`) y descarga de archivos protegidos (`GET /archivo`).
- **Generación 100% en caliente (stateless) en memoria**: Tanto para **Boletines de Primaria** (`/api/cys/pdf/generar`, dev `/__cys/pdf-prueba`) como para **Informes de Maestras** (`/api/cys/pdf/informe/generar`, dev `/__cys/pdf-informe`), el worker privado Chromium headless recibe la petición, consulta la instantánea autoritativa (`GET .../instantanea`) con las credenciales institucionales, renderiza el documento inyectando el snapshot en memoria, revalida que la huella SHA-256 no haya cambiado concurrentemente (409 ante discrepancias), valida dimensiones A4 y devuelve los bytes del PDF en memoria.
- **Infraestructura compartida (`src/shared/pdf/`)**: Unifica el cliente HTTP (`pdfClient.ts`), normalización de errores (`pdfError.ts`), armado de archivos ZIP en memoria con `fflate` (`pdfZipBuilder.ts`), botón de descarga individual (`SharedDownloadPdfButton.tsx`) y modal de generación por lote (`SharedBatchPdfModal.tsx`).
- **Registros de Asistencia Primaria**: Se generan sin servidor PDF, de forma puramente nativa en el navegador mediante `window.print()` sobre la plantilla SVG optimizada de 1 página A4 horizontal.
- **Limpieza de almacenamiento VPS**: Se introdujo `deploy/cleanup-vps-pdf-storage.ps1` y se ajustó `deploy/apply-pocketbase-workflow.sh` para purgar directorios residuales de PDFs (`cysemissions001`, `cysrptemis00001`) de `pb_data/storage`, backups y milestones, compactando el WAL de SQLite.

## Incorporación de Nivel Inicial (Jardín) y ordenamiento unificado — 31 de octubre de 2026

Se integró de extremo a extremo el soporte para **Nivel Inicial (Jardín de Infantes)** en el sistema institucional:
- **Estructura y salas unificadas**: Incorporación formal del nivel `Inicial` y de sus dos salas multiedad oficiales:
  - `Sala de 2 y 3 años` (con `orden` 2 y sin escala de calificaciones).
  - `Sala de 4 y 5 años` (con `orden` 4 y sin escala de calificaciones).
- **Esquema de datos y migración** (`pb_migrations/1792500000_added_kindergarten_level_and_courses.js`):
  - Nuevo campo `orden` (numérico entero) en la colección `cursos` para garantizar la secuencia pedagógica natural (salas de inicial con órdenes 2 y 4; grados de primaria con orden 10 + grado, ej. 11 a 17).
  - Nuevo campo `modalidad_jornada` (selector: `Mañana`, `Tarde`, `Jornada Completa`) en la colección `inscripciones` para modelar la jornada escolar flexible.
  - Creación automática del nivel `Inicial` y alta/actualización de las dos salas con `escala_id` vacío.
- **Aislamiento riguroso de regímenes de Primaria**:
  - **Boletines**: Al carecer de `escala_id`, las salas de jardín quedan completamente aisladas del régimen de boletines. Los gateways de configuración curricular (`pb_hooks/lib/curriculum.js`) y de gestión directiva/docente (`pb_hooks/lib/teacherAccess.js`) cuentan con la guarda `requireGradebookCourse`, rechazando con `400 Bad Request` cualquier operación sobre cursos sin escala.
  - **Informes de Maestras (Fase 1)**: Los tipos de informe de áreas especiales (`PRIMER_BIMESTRE`, `PRIMER_CUATRIMESTRE`, `CICLO_FINAL`) en `pb_hooks/lib/teacherReports.js` rechazan con `400 Bad Request` la emisión o consulta para cursos que no pertenezcan al Nivel Primario (`isPrimaryCourse`), protegiendo el catálogo e instancias vigentes.
  - **Asistencia**: El subsistema de asistencia primaria (`pb_hooks/lib/attendanceService.js`) restringe sus operaciones exclusivamente a grados primarios.
- **Evolución del Directorio de Alumnos (`/app/alumnos`)**:
  - Selector de nivel `Todos` / `Inicial` / `Primario` con componente `Segmented` y filtrado server-side dinámico en `AlumnoFilters.tsx`.
  - Paleta visual dedicada para salas de jardín (`KINDERGARTEN_PALETTE` en `gradeColors.ts`): naranja institucional (`#c2410c`, tag `orange`) para Sala de 2 y 3 años, y verde azulado / cian institucional (`#0f766e`, tag `cyan`) para Sala de 4 y 5 años.
  - Soporte completo para doble responsable familiar: carga y edición en `AlumnoFormModal`, visualización en `AlumnoDetailModal` y persistencia relacional M:N en `alumno_responable`.
- **Pipeline de ingesta de estudiantes (`scripts/ingest-students.mjs`)**:
  - Normalización automática de denominaciones de salas y jornadas escolares.
  - Deduplicación compuesta `apellidos|nombres|fecha_nacimiento` para alumnos sin DNI o con documento en trámite.
  - Tolerancia para alumnos sin legajo o sin credenciales Acadeu.

## Informes de Maestras — Fase 1 (CICLO_FINAL) lista para pruebas y feedback — 20 de octubre de 2026

Se completó de punta a punta la Fase 1 (`CICLO_FINAL` — Informes Finales de Áreas Especiales) del plan de Informes de Maestras (`docs/teacher-reports-plan.md`) y se realiza un alto antes de las Fases 2 y 3 para llevar adelante pruebas graduales y recoger feedback sobre el flujo completo:
- **Esquema y catálogo de plantillas** (`1792440000_created_teacher_reports_collections_and_seed.js`, `1792440100_updated_teacher_reports_templates_catalog.js` y `1792440200_multi_course_teacher_report_links.js`): colecciones `plantillas_informe`, `items_plantilla_informe`, `instancias_informe`, `tokens_acceso_informe` (con soporte multirrelación `instancia_ids` para sets de grados en un único enlace), `evaluaciones_informe`, `respuestas_item_informe` y `visados_informe` (la colección inicial `emisiones_informe` fue desmantelada en `1792600000_removed_pdf_emissions_storage.js`). Catálogo completo para las 5 áreas especiales: **Educación Física** separada en 3 bloques de grados (`1.° a 3.°` con 24 ítems, `4.° y 5.°` con 20 ítems, `6.° y 7.°` con 22 ítems) y **Artes Visuales** (18 ítems), **Inglés** (18 ítems), **Educación Musical** (19 ítems) y **Tecnología** (17 ítems) con consignas unificadas de 1.° a 7.° grado.
- **Reglas de negocio y gateways (`pb_hooks/lib/teacherReports.js`, `pb_hooks/teacher_reports.pb.js`)**: escala de `Desempeño General` dinámica según el ciclo pedagógico del grado (conceptual en 1.er Ciclo `1.° a 3.°`, alfanumérica `1..10` en 2.° Ciclo `4.° a 7.°`), campo opcional de `observaciones` habilitado en informes finales para devolución o notas de PPI, concurrencia optimista, enlaces mágicos enriquecidos por set de grados (`cursoIds`) con entrega independiente por grado e invalidación automática de visados y PDFs ante correcciones o cambios de datos de alumno/cursada.
- **Frontend y emisión PDF A4 (`src/modules/informes/`, `informe-render.html`, `scripts/local-pdf-plugin.ts`, `scripts/build-pdf-worker.mjs`)**: sección institucional `/app/informes` con atajos de selección de grados (`Todos`, `1.er Ciclo`, `2.° Ciclo`), ruta pública `/carga-informe` con selector de grado activo, guardado progresivo y entrega atómica por grado, revisión directiva alumno por alumno, y esqueleto de documento A4 con generación individual y lote ZIP por instancia.

## Febrero y días sin clases — 9 de octubre de 2026

El registro incorpora febrero y calcula acumulados desde ese mes. Calendario agrega `SIN_CLASES` con selección de un día o rango, compartido por todos los cursos del ciclo. Sus fechas quedan sin marcas ni texto impreso, no generan observaciones y no cuentan en días hábiles, presencias, ausencias ni tardanzas. Permite inicio tardío de febrero, cierre anticipado de diciembre y receso invernal sin inventar fechas. La migración `1791549000_attendance_non_class_days.js` y el esquema se validaron en PocketBase temporal con datos sintéticos; 20 pruebas de dominio/HTTP, navegación y presentación pasaron. La aplicación a la base habitual sigue pendiente: revisión automática rechazó detener/migrar/reiniciar la instancia local con «blocked by policy». No se modificó su contenido ni se accedió al VPS. Procedimiento en `docs/primary-attendance-records.md`.

## Dataset local para registros de asistencia — 9 de octubre de 2026

Por autorización expresa del usuario, la base habitual de `127.0.0.1:8090` se limpió y repobló desde un CSV externo con 30 alumnos reales del ciclo 2026: 11 de 3.º y 19 de 4.º, 29 responsables y 30 vínculos e inscripciones. Esta autorización reemplaza la indicación anterior de conservar intacta la base habitual. Se mantienen catálogos y calendarios; asistencia diaria, registros de curso y cierres bimestrales quedan vacíos. Las notas de B1/B2 son de prueba reproducibles, guardadas por gateway docente en cuatro borradores sin enlaces vigentes, entregas ni visados. Se preservan las altas de mayo y se confirma el rango evaluable 1..4 para este ensayo. No se accedió al VPS. Respaldo, límites y procedimiento en `docs/pocketbase-environments.md`; los datos reales no forman parte de Git ni del seed sintético.

## Registros de asistencia de primaria — integración en dev, 8 de octubre de 2026

La feature se integra en `dev` por autorización del usuario, con navegación mes → cursos → registro y calendarios contextuales. La plantilla SVG de ambos ciclos emite una sola página A4 horizontal; es la única presentación vigente del registro. Las bajas permanecen todo el año con su número de orden; la asistencia cuenta hasta el egreso inclusive y edades/nacionalidad reflejan quienes quedan al último día. Las notas se consultan automáticamente por ciclo y bimestre del mes y pueden aparecer después de abrir el calendario. Los días hábiles son informativos; el acumulado incluye el mes actual y se identifica como provisorio si faltan meses anteriores. Los gateways guardan agregados transaccionalmente y rechazan revisiones vencidas, preservando borradores locales ante conflictos. La validación comprende 19 pruebas de dominio/HTTP y pruebas de navegación, presentación y PDFs con datos sintéticos. El contrato, operación y límites están en `docs/primary-attendance-records.md`. Integrar el código no aplica las migraciones a la base habitual ni despliega en producción.

## Salvaguardas documentales y cursadas parciales publicadas

El plan vigente está en `docs/gradebook-pdf-emission.md`, sección Casos de borde. El usuario confirmó mantener NO por defecto en apoyos y que dirección defina los bimestres evaluables independientemente de las fechas administrativas. Las etapas 1A/1B están publicadas: guarda del servidor contra identidad/apoyos incompletos, preparación documental anticipada en revisión y accesos al formulario existente de ficha y al bimestre de apoyos, con retorno al alumno original. Realtime actualiza el diagnóstico sin reemplazar ediciones académicas locales. La corrección de un NO antiguo sin especificar conserva la retirada de visado del gateway. Las etapas 1A/1B no agregan migraciones. La etapa 2 está implementada en código y ensayada: rango evaluable inclusivo, baja con último boletín, cancelación sin cursada y confirmación obligatoria de cursadas pendientes antes de nuevas entregas. La migración 1790850000 se ensayó aisladamente y se aplicó a producción el 3 de octubre; 8090 permanece intacto por indicación del usuario. La etapa 3 también está implementada y validada: altas tardías con asteriscos en notas, guiones en PPI/asistencias y observación de legajo conforme a los ejemplos de dirección; apoyos editables en el primer bimestre evaluable. Confirmar ingreso tardío confirma la documentación anterior en legajo y el modal lo informa. El cuarto bimestre conserva el bloqueo de render por fuentes anuales pendientes. Backend, worker y frontend están publicados en producción; ver el hito de B1 en gradebook-pdf-emission.md.

El briefing de ingesta histórica de grades_bulk_import_analysis (832b924) se revisó el 2 de octubre y sus herramientas se integraron posteriormente mediante PR #14. El hito productivo del 3 de octubre conserva B1 completo (83 visados), B2 vacío, cuatro DNI pendientes de PDF y 81 cursadas por confirmar antes de nuevas entregas. La etiqueta hito-b1-completo-2026-10-03 y el respaldo /root/pb/milestones/20261003-b1-completo-b2-vacio identifican ese estado. La regresión sintética cubre matrículas restauradas después de una entrega y preservación de los visados anteriores. El usuario confirmó el vaciado intencional de las tablas operativas locales después de una prueba de ingesta dirigida por error a loopback. Por su indicación se conserva esa base intacta y detenida; las pruebas usan instancias temporales sintéticas. No se reemplazó con el snapshot anterior.

## Release de pulido de boletines PDF

Los cambios del 1 de octubre simplifican la revisión y descarga: listado alfabético sin buscador ni textos introductorios, progreso junto al listado, botón Visar / Quitar visado, descarga individual sin vista previa y obtención automática al abrir PDFs del curso. Dirección ve PDF listo o Falta visar; los fallos reales permanecen diferenciados. Las observaciones confirmadas vacías se imprimen como --- centrado.

El servidor mantiene un PDF vigente por matrícula y período, invalidación acumulativa, limpieza periódica y reutilización de emisiones. La regeneración se resuelve durante la siguiente obtención, sin decisiones técnicas para dirección. La release no agrega migraciones ni cambia el esquema: requiere actualizar pdfEmissions.js, el worker/plantilla y el frontend. El estado histórico de las etapas anteriores se conserva más abajo.

## Propósito

Crecer y Ser es una aplicación web de gestión escolar conectada directamente a PocketBase. Centraliza alumnos, responsables familiares, inscripciones, estructura curricular por nivel, períodos, informes de maestras y carga de boletines.

## Estado funcional

- Autenticación institucional y rutas protegidas.
- Directorio de alumnos con búsqueda, filtros combinados por nivel (Todos / Inicial / Primario), curso/sala y condición lectiva, paginación server-side, vista en tabla y tarjetas.
- Alta, edición, ficha integral, baja y eliminación de alumnos con soporte completo para doble responsable familiar.
- Gestión de inscripción, cursada anual, modalidad de jornada (`Mañana`, `Tarde`, `Jornada Completa`), responsables vinculados y credenciales Acadeu.
- Portal de boletines exclusivo de Nivel Primario con constructor curricular, materias, criterios y períodos.
- Informes de maestras de áreas especiales (Fase 1: Ciclo Final) protegidos para Nivel Primario.
- Registros mensuales de asistencia y calendario escolar protegidos para Nivel Primario.
- Tablero unificado de carga, avance y revisión por curso.
- Workflow de boletines con enlaces docentes descartables, guardado progresivo, envío completo y control institucional exclusivo.
- Landing institucional y tema claro como única presentación en toda la aplicación.

## Stack vigente

- React 19 y React DOM 19.
- TypeScript 6 con configuración estricta.
- Vite 8.
- Ant Design 6 e iconos oficiales.
- React Router 7.
- Zustand 5.
- PocketBase SDK 0.27.
- Day.js.

## Rutas

| Ruta | Pantalla |
| --- | --- |
| `/` | Sitio institucional |
| `/login` | Acceso institucional |
| `/carga` | Carga pública mediante token docente |
| `/carga-informe` | Carga pública de informes mediante token docente |
| `/app/alumnos` | Directorio y gestión de alumnos (Nivel Inicial y Primario) |
| `/app/informes` | Informes de maestras: selección de tipo, tablero y revisión |
| `/app/boletines` | Redirección de compatibilidad a Bimestres |
| `/app/boletines/calificaciones` | Bimestres: selección, tablero de carga y revisión |
| `/app/boletines/constructor` | Constructor de la malla curricular |

## Arquitectura

- `src/core`: cliente PocketBase y servicios transversales.
- `src/store`: estado global de sesión y ciclo lectivo.
- `src/modules`: dominios funcionales con componentes, modelos y servicios propios.
- `src/shared`: composiciones, estilos y hooks reutilizables.
- `src/theme`: paleta, tokens y configuración central de Ant Design.
- `pb_migrations`: evolución desplegable del esquema y de las reglas de PocketBase.
- `pb_hooks`: gateway HTTP, autorización y transacciones del acceso docente e informes.
- `pb_schema.json`: snapshot legible del backend y sus relaciones.
- `deploy`: unidad systemd, Caddyfile e instrucciones operativas del VPS.

PocketBase dispone de dos entornos independientes sobre la versión `0.22.17`. Producción continúa en el VPS y desarrollo funciona localmente en Windows ARM64, aislado en `C:\pocketbase` y accesible sólo mediante `127.0.0.1:8090`. El frontend local usa `.env.development.local`; datos, credenciales, claves y backups sin cifrar permanecen fuera del repositorio y de OneDrive. Sólo el contenedor de recuperación cifrado puede almacenarse en OneDrive.

El frontend productivo está preparado como SPA de Vite para Vercel. La configuración versionada resuelve rutas profundas de React Router y exige una URL HTTPS explícita de PocketBase durante el build remoto. El cliente no conserva un fallback productivo, por lo que un entorno incompleto falla de forma visible en vez de conectarse a otra base. Mientras no exista un PocketBase de staging, los Preview Deployments no reciben acceso a ningún backend. El procedimiento canónico está en `docs/vercel-deployment.md`.

La renovación de la landing pública y del acceso institucional fue aprobada, fusionada y desplegada en producción. El formulario de consultas es funcional y entrega los mensajes mediante el gateway SMTP de PocketBase. `docs/landing-production-readiness.md` conserva el cierre y los criterios verificados de ese trabajo.

El repositorio usa `master` como rama productiva y `dev` como rama permanente de integración para desarrollo local. Las features se integran en `dev`, las releases se promueven hacia `master` mediante fast-forward tras verificar `Quality` en verde (con pull request opcional) y los hotfixes productivos deben retornar después a `dev`. La estrategia completa está en `docs/branching-strategy.md`.

La instancia local se inicializó el 20 de septiembre de 2026 desde una copia consistente y anonimizada de producción. No conserva usuarios, administradores, enlaces docentes, logs ni backups productivos. También existe una reconstrucción desde cero mediante baseline, migraciones, credenciales locales generadas y seed sintético; el simulacro completo fue validado sobre un directorio vacío. `pb_migrations` y `pb_hooks` se cargan directamente desde el checkout, por lo que Git es el canal de promoción del backend. `pb_data` nunca viaja de desarrollo al VPS. El contrato canónico está en `docs/pocketbase-environments.md` y la explicación operativa para el propietario del proyecto en `docs/guia-operativa-pocketbase-dev-produccion.md`.

Los servicios transforman registros `snake_case` de PocketBase en modelos de dominio `camelCase`. El servicio Node/Chromium se limita a generar PDF; las operaciones públicas privilegiadas se implementan como hooks de PocketBase versionados con el proyecto. El formulario de contacto de la landing despacha consultas mediante el endpoint `/api/cys/contacto` (manejado por `pb_hooks/contacto.pb.js` y `pb_hooks/lib/contactService.js`), con protecciones honeypot, limitación de tasa por IP y envío SMTP institucional hacia `secretariacreceryser@gmail.com`.

La carga institucional y la carga por enlace comparten el editor de boletín y se diferencian mediante `GradebookAccessPolicy` y `GradebookDataSource`. PocketBase dispone desde el 14 de septiembre de 2026 de gateways separados que vuelven a validar autorización, alcance y estado dentro de cada transacción. `/carga` usa exclusivamente las rutas docentes y cada enlace abarca un curso y período completos; no se admiten accesos por materia.

`instancias_carga_boletin` representa una única máquina de estados por curso y período:

| Estado | Control de escritura | Salida válida |
| --- | --- | --- |
| `BORRADOR_DOCENTE` | Docente mediante enlace vigente | Envío completo a dirección |
| `CONTROL_DIRECTIVO` | Usuario institucional autenticado | Estado terminal con revisión y corrección |

La configuración de `curso_materias` pertenece ahora a un ciclo lectivo. Materias, orden y criterios se modifican mediante el gateway institucional y quedan cerrados para ese curso y ciclo desde la primera emisión de un enlace. La emisión exige escala con valores, materias y exactamente cinco criterios por materia. El constructor de un ciclo nuevo comienza con su propia malla; el catálogo de nombres de materias continúa compartido.

`visados_boletin` representa la revisión individual posterior a la entrega, con una fila por instancia y matrícula. La entrega crea las filas en `PENDIENTE_REVISION`; dirección puede pasar cada una a `VISADO` con una revisión esperada. Una corrección retira automáticamente el visado del alumno afectado e incrementa su revisión de contenido. La revisión del curso permanece bajo `CONTROL_DIRECTIVO`; `LISTO_PARA_PDF` es una proyección autoritativa del servidor cuando todos los boletines requeridos están visados. No hay generación de PDF implementada todavía.

El gateway institucional informa etapas de curso y conteos de visados; el tablero ya no deduce el workflow a partir de porcentajes. Los porcentajes siguen indicando progreso académico. Si ingresa un alumno después de la entrega, la revisión informa el desajuste y ofrece incorporarlo explícitamente sin alterar los boletines ya visados. Los alumnos dados de baja después de la entrega conservan su fila de revisión.

El guardado docente es progresivo, pero el envío es atómico y sólo ocurre cuando el servidor verifica la completitud de todo el curso. El traspaso elimina inmediatamente la llave docente y no puede revertirse. Dirección recibe una revisión de solo lectura y corrige de forma atómica por materia: sólo una puede editarse por vez y sus acciones de guardado o descarte permanecen en la tarjeta correspondiente. La interfaz nunca monta dos formularios editables a la vez y las colecciones de notas, criterios y cierres no admiten escrituras directas desde clientes.

Las correcciones directivas usan concurrencia optimista por curso y período. Un gateway de lectura devuelve la libreta completa y su revisión desde una misma transacción; cada guardado envía esa versión como precondición. PocketBase la compara dentro de la transacción y rechaza con `409` cualquier revisión vencida antes de escribir. Los cambios de instancia se distribuyen por Realtime; Zustand conserva versiones monotónicas e invalida tablero, resumen y detalle. Un cambio remoto nunca reemplaza un formulario con datos locales pendientes y un resultado de red incierto exige reconciliación antes de reintentar. `docs/concurrency-model.md` define este patrón para las próximas features multiusuario.

Las migraciones de workflow, los hooks y las reglas están versionados con el proyecto y desplegados en el VPS. `1789346400_simplified_unidirectional_gradebook_workflow.js` reduce la máquina a sus dos estados vigentes, `1789474000_added_recoverable_teacher_links.js` incorpora la recuperación cifrada y `1789477600_removed_teacher_link_state.js` elimina `activo` y garantiza una llave única por alcance. El contrato y los alcances se documentan en `docs/magic-link-gradebook.md`; la seguridad y las operaciones del VPS se describen en `docs/pocketbase-magic-link-hardening.md` y `deploy/README.md`.

Los enlaces no tienen vencimiento ni estado activo/inactivo. Existe como máximo una llave por curso y período: eliminarla corta el acceso y regenerarla reemplaza inmediatamente el secreto anterior sin afectar el borrador. La entrega atómica elimina la llave vigente.

Los secretos nuevos conservan SHA-256 para autenticación y una copia AES-256-GCM para recuperación institucional. El gestor puede copiar o compartir nuevamente la llave vigente sin rotarla; la clave de cifrado vive exclusivamente en el VPS. Los enlaces anteriores a esta arquitectura requieren una única regeneración.

## Arquitectura UX/UI

La selección de bimestres y meses de asistencia comparte las tarjetas y grilla adaptables de `src/shared/components/NavigationCard`, con estilos basados en el tema. Cada dominio aporta sus datos, acción y estado opcional; los meses abiertos se distinguen mediante una etiqueta con texto y verificación. Es el primer paso de centralización gradual de la zona operativa, documentado en `docs/ux-modernization.md`.

El marco aprobado el 9 de octubre de 2026 comparte un fondo azul muy claro entre sidebar y topbar, con textos oscuros y sin borde exterior. La franja del logo y la topbar comparten altura de 64 px en escritorio. Boletines funciona exclusivamente como desplegable; sólo sus subsecciones cambian el contenido operativo.

`MainLayout` contiene la navegación, barra superior, breadcrumbs y el `Outlet` de las rutas privadas. Cada pantalla operativa usa `SectionLayout`, que encapsula `PageHeader` y el ritmo vertical con el contenido.

La tipografía de títulos y navegación es Manrope; Inter se reserva para lectura y controles. Los colores, radios y familias tipográficas se centralizan en `src/theme` y las variables globales. Las reglas específicas viven en CSS Modules próximos al componente; `src/index.css` conserva estilos heredados que deben reducirse gradualmente, no ampliarse.

El producto es desktop first para equipos escolares, con validación prioritaria en 1366, 1440 y 1920 px. El soporte móvil sigue siendo obligatorio para navegación, modales y tareas compatibles.

El Directorio de Alumnos (`/app/alumnos`) incorpora un control `Segmented` superior para conmutar el nivel institucional (`Todos`, `Inicial`, `Primario`), adaptando las opciones del selector de cursos/salas y sincronizando la consulta server-side. Los cursos de Nivel Inicial cuentan con su propia paleta de insignias (`KINDERGARTEN_PALETTE`), identificando con claridad la pertenencia a *Sala de 2 y 3 años* y *Sala de 4 y 5 años*.

La sección institucional `Bimestres` concentra la selección del período, el seguimiento y la operación por curso. `Boletines` es sólo un desplegable de la barra lateral que conserva el área de trabajo hasta elegir `Bimestres` o `Constructor`. Se retiró la portada de atajos; `/app/boletines` redirige a Bimestres por compatibilidad. La antigua ruta `/app/boletines/monitoreo` sólo conserva una redirección de compatibilidad y no debe volver a exponerse en la navegación.

El tablero distingue el avance académico del control operativo. Las etapas `PENDIENTE_CONFIGURACION`, `PENDIENTE_EMISION`, `CARGA_DOCENTE`, `CARGA_PAUSADA`, `REVISION_DIRECTIVA` y `LISTO_PARA_PDF` provienen del servidor. Eliminar un enlace conserva el borrador y generar uno nuevo lo reanuda.

La tabla de grados muestra por separado el progreso de llenado docente y el de revisión directiva. La revisión se presenta como no habilitada hasta que el curso se entrega; luego muestra el conteo de boletines visados sobre el total de la entrega. El estado indica sólo la instancia del workflow, sin repetir ese conteo. Los grados se identifican por su número y el tablero no filtra por condición de entrega.
Cada curso muestra una única acción según la etapa: acceso al gestor de enlaces antes de la entrega o apertura de la revisión después. La tabla distribuye sus columnas según el ancho disponible y conserva desplazamiento horizontal sólo para pantallas estrechas.

El listado de revisión presenta alumnos en orden alfabético por apellido y nombre, sin buscador ni textos introductorios. Su barra superior contiene el botón de PDFs a la izquierda y el progreso de visados a la derecha, sin un contador adicional de estudiantes. En la libreta directiva, Anterior y Siguiente comparten ese orden y recorren únicamente los boletines incorporados a la revisión. La selección del alumno pertenece a la pantalla de revisión para mantener sincronizados la libreta, el estado de visado y la acción correspondiente; los extremos de la lista no permiten avanzar fuera del curso.
Después de una corrección confirmada, la libreta conserva su contenido y posición de scroll mientras consulta la nueva instantánea. Durante esa lectura los controles quedan temporalmente inactivos; una falla mantiene los datos anteriores visibles y ofrece reintentar, sin habilitar escrituras con una revisión vencida.

La cabecera de revisión destaca el curso, turno y bimestre sin repetir la entrega. En el detalle, la barra sticky del alumno muestra sólo VISADO o SIN VISAR y las acciones Visar / Quitar visado y Descargar PDF. El mismo botón cambia entre Visar y Quitar visado según el estado del alumno, con confirmación y control de concurrencia; una corrección sigue retirando automáticamente el visado. La descarga directa exige los visados acumulativos vigentes del corte y no abre una vista previa. El conteo se conserva en el listado del curso. El porcentaje de materias en esa barra se reserva para la carga docente; la revisión parte de boletines ya entregados. Los estilos de esta composición viven junto a los componentes y usan los tokens del tema.
La barra sticky se adhiere al borde superior del viewport al desplazarse; el encabezado del shell participa del flujo normal y no requiere reservar un espacio superior.
En las tarjetas de materias de la revisión directiva se omite el indicador de completitud, ya implícita en la entrega. El valor de PPI se muestra en el encabezado y su interruptor ocupa ese mismo lugar durante la edición, junto a las acciones de guardar o descartar. La carga docente conserva sus indicadores de completitud.
Los conceptos pedagógicos de cada materia usan una medida máxima de lectura y reservan una zona propia para la calificación. Cuando la tarjeta se estrecha, la calificación pasa debajo del texto para evitar superposiciones; esta composición se comparte entre revisión directiva y carga docente.

Apoyos e Integración Escolar se presenta como una tarjeta de evaluación con la misma estructura visual de las materias: franja de título, insignia y controles de edición locales. La etiqueta `Trayectoria anual` y las tarjetas internas de primer y cuarto bimestre conservan su alcance funcional.

## Preparación de la plantilla de boletines PDF

El trabajo comienza por una plantilla centralizada de 13 páginas, adaptada a A4 por decisión del usuario. Se completó el relevamiento inicial y se recuperaron cuatro recursos institucionales del editable, sin incorporar información personal al repositorio. La plantilla base React contiene una portada aprobada, la página institucional 2 con la excepción de escala para 7.º confirmada, la página 3 de integración y materias formativas, la página 4 de Lengua y Matemática aprobada y todas las materias académicas renderizadas hasta página 7 de primer ciclo y página 8 de segundo ciclo; los cuatro cierres bimestrales están renderizados con diseño aprobado y las dos hojas finales anuales están completas para revisión visual; el generador institucional todavía no está implementado. El avance, las decisiones y el próximo paso se registran en [gradebook-pdf-reference.md](gradebook-pdf-reference.md); las mediciones y los recursos están en [gradebook-pdf-template-spec.md](gradebook-pdf-template-spec.md). La vista previa local se abre en `/plantilla-boletin.html?grado=1` con Vite; admite grados 1–7. Usa una instantánea curricular de PocketBase local 2026 con materias y conceptos por grado; notas, datos personales y asistencias permanecen ficticios. No consulta la base en tiempo real. La portada delimita cinco celdas dinámicas y deja sección, turno y jornada como configuración estática del documento. El ciclo pedagógico se deriva del grado numérico (1–3 primer ciclo, 4–7 segundo) sin agregar un campo a la base. La vista previa permite resaltar campos y valores derivados sin imprimir las marcas. La página 2 es estática: sólo en 7.º agrupa En Proceso y No alcanzó los objetivos como Desaprobado. Las tablas formativas y académicas comparten presentación y celdas; la distribución por ciclo está implementada en todas las materias y los cuatro cierres reutilizan un componente compartido entre ciclos, con datos independientes y firmas estáticas para papel. No quedan páginas reservadas: síntesis/promoción y registro administrativo están implementados con valores futuros y firmas estáticas. El usuario aprobó el diseño v1 completo. Se revisan ahora siete variantes con conceptos reales de la malla local, sin duplicar estilos. Queda definir el origen de datos anuales antes de integrar la emisión. En segundo ciclo, Ciencias Sociales y Ciencias Naturales reemplazan Conocimiento del Mundo; la referencia corregida confirma 14 hojas para segundo ciclo, frente a 13 para primero. La vista previa ya bifurca todas las materias y el índice por grado, conservando estilos y tablas compartidos. El mapa de materias y el desplazamiento de los cierres están documentados en la referencia canónica. La prueba visual académica en A4 está realizada; la exportación real sigue pendiente.

## Estado de calidad

La evolución de visado y malla anual está implementada y aplicada en PocketBase local y en el VPS. Se verificó en una base sintética aislada, sobre una copia de desarrollo local y sobre una copia consistente de la base del VPS. El despliegue remoto del 26 de septiembre de 2026 tiene el respaldo `/root/pb/deploy_backups/20260926-094932`. La generación dinámica del PDF sigue pendiente.

El 27 de septiembre de 2026, el pull request #6 integró en `master` el frontend compatible con el gateway curricular y el visado. Vercel publicó el nuevo bundle con los endpoints de etapas y revisión y la URL HTTPS del VPS; las rutas públicas y profundas respondieron correctamente. Antes de la fusión se confirmó que los seis hooks y las dos migraciones de esta evolución coincidían con el VPS, considerando los finales de línea de Windows, y que ambas migraciones constaban en su historial. No fue necesario reinstalar PocketBase ni reemplazar `pb_data`.

- `npm run lint`: sin errores ni advertencias.
- `npm run build`: correcto (TypeScript estricto y Vite bundle completados con éxito).
- `scripts/test-kindergarten-isolation-http.mjs`: verificación automatizada exitosa del aislamiento de Nivel Inicial en boletines, informes y asistencias.
- `node --check scripts/ingest-students.mjs`: sintaxis e integridad del script de ingesta validadas.
- Advertencia conocida: el bundle principal supera 500 kB minificado; requiere una estrategia posterior de partición de código.
- La modernización UX/UI fue aprobada y fusionada en `master`.
- El workflow unidireccional fue validado sobre una copia aislada y desplegado; el servicio, el esquema de dos estados y la ausencia de rutas de retorno fueron verificados en el VPS.
- La recuperación cifrada y el modelo de llave única sin `activo` están desplegados; el índice de alcance y la retirada del endpoint de estado fueron verificados en el VPS.
- La protección optimista del gateway está desplegada en PocketBase con el respaldo `/root/pb/deploy_backups/20260916-085138`. La carrera aislada sobre una copia de `pb_data` confirmó un único guardado, rechazo `409` de la revisión vencida y recepción del evento Realtime. El frontend compatible está publicado en Vercel.
- El entorno PocketBase local está instalado, saneado y validado. Responde al health check, escucha sólo en loopback, autentica exclusivamente cuentas locales y carga los hooks y migraciones versionados del repositorio.
- La preparación del frontend para Vercel está versionada y validada: build productivo con URL explícita, rechazo de variable ausente o loopback, fallback SPA para rutas profundas y compatibilidad CORS confirmada contra el VPS.
- La cadena de migraciones incluye una baseline condicional anterior a la primera evolución incremental. Una base vacía puede reconstruirse con datos sintéticos mediante `deploy/setup-pocketbase-dev.ps1`; el backup local cifrado y la restauración autenticada también fueron probados de extremo a extremo.
- El primer contenedor real de recuperación local se creó en OneDrive y se verificó por SHA-256 el 20 de septiembre de 2026. La frase de recuperación no se guarda en el proyecto y queda bajo custodia personal.
- El formulario de contacto de la landing, el servicio SMTP de Gmail (puerto 587) y el endpoint seguro `/api/cys/contacto` fueron probados y configurados en desarrollo local y en el VPS de producción. Los scripts de despliegue `deploy/publish-pocketbase.ps1` y `deploy/apply-pocketbase-workflow.sh` incluyen la transferencia y verificación de los hooks de contacto.
- La landing institucional y la pantalla de acceso (`/login`) disponen de soporte responsive adaptado para pantallas móviles, con diseño renovado para los niveles educativos.
- La integración continua ejecuta instalación reproducible, auditoría de dependencias productivas, lint y build sobre `dev`, `master` y sus pull requests. Vercel construye y publica únicamente `master`; el build de Preview se omite para las demás ramas mientras no exista un backend de staging.
- La auditoría de dependencias no informa vulnerabilidades conocidas después de actualizar React Router a `7.18.4`, posterior a la corrección de seguridad `7.18.2`, y renovar las dependencias transitivas compatibles del lockfile.

Las operaciones destructivas o de escritura sobre datos escolares deben probarse con datos descartables y confirmación explícita del alcance.

La plantilla documental usa conceptos y PPI a 10 pt. Las consignas que no caben pasan automáticamente a 9 pt con espaciado compacto; los siete grados están verificados sin desbordes. Los casos que no quepan a 9 pt quedan marcados para revisión antes de la futura emisión. El detalle está en `docs/gradebook-pdf-template-spec.md`.

La estrategia de negocio de emisión PDF está propuesta en `docs/gradebook-pdf-emission.md`: instantánea y archivo protegido, invalidación vinculada al visado, eliminación del archivo invalidado y generación individual/por grado. No está implementada; las propuestas de elegibilidad y dependencias acumulativas deben acordarse antes de incorporar la interfaz.

La emisión individual sin esperar al curso completo está confirmada. La garantía acumulativa propuesta usa dependencias de visado por período y revalidación de descarga en servidor; no es firma digital ni implementación existente. Los períodos previos requeridos con visado faltante no se omitirán silenciosamente.

Primera etapa PDF aplicada sólo a desarrollo local: migración `1790553600_versioned_approval_authorization.js`, generación monotónica de visados y elegibilidad acumulativa en la respuesta de revisión. La UI informa visados completos o motivos de bloqueo y reconsulta ante eventos del curso. Esquema y scripts de promoción actualizados; VPS sin cambios. Motor, archivos e instantánea documental aún pendientes. Evidencia y respaldo en `docs/gradebook-pdf-emission.md`.

La lectura de preparación documental ya está implementada en desarrollo: GET de instantánea acumulativa, protegido y transaccional, sin persistencia. El usuario confirmó un tutor único; la lectura bloquea cero o varios responsables distintos. Devuelve datos académicos hasta el corte y huella, con pendientes explícitos de fuentes anuales. El contrato, servicio y adaptador a la plantilla de primer ciclo están implementados y verificados con una lectura local. Segundo ciclo se bloquea hasta cargar y validar su catálogo de concepto y número; el peso de escala no se imprime como nota. Conexión de la vista previa operativa, fuentes anuales, motor y almacenamiento siguen pendientes; VPS sin cambios. Detalle y pruebas en `docs/gradebook-pdf-emission.md`.

La vista previa individual ya está conectada a la instantánea local desde la revisión directiva. Reutiliza la plantilla mediante carga diferida, consulta cada apertura, muestra bloqueos y pendientes y se desmonta al cambiar el alcance o la versión del workflow del curso. Verificada con 13 páginas de primer ciclo y manejo de error/reintento; segundo ciclo conserva su bloqueo por escala pendiente. La generación y el almacenamiento PDF siguen pendientes. Procedimiento y evidencia en `docs/gradebook-pdf-emission.md`.

Prueba local Chromium de PDF completada con muestras de ambos ciclos: 13/14 páginas A4; helper reproducible en `deploy/probe-document-pdf.cjs`, sin nuevas dependencias productivas. Aviso anual oculto durante bimestres 1–3. Archivos experimentales fuera del repositorio; aún no hay worker productivo, almacenamiento ni descarga vigente. Evidencia y límites en `docs/gradebook-pdf-emission.md`.

La vista previa local incorpora «Generar PDF de prueba»: el servidor de desarrollo obtiene una instantánea autenticada, renderiza la plantilla con Edge y revalida su huella y visados antes de descargar. No persiste archivos ni sustituye la emisión vigente pendiente. Sólo desarrollo; dependencias Playwright y pdf-lib de desarrollo. Contrato, pruebas y límites en `docs/gradebook-pdf-emission.md`.

Los tres campos de apoyos/integración de la página 3 ya tienen fuente en `inscripciones`: apoyos y detalle desde primer bimestre, promoción con acompañamiento sólo en cuarto. No deben confundirse con las fuentes pendientes de la hoja anual de síntesis/promoción. El adaptador conserva la semántica anual y omite el detalle no aplicable cuando apoyos es NO; los valores realmente no especificados permanecen sin dato.

Emisión individual persistida en desarrollo: `emisiones_boletin` almacena PDF protegido, instantánea y dependencias. El generador local publica con sesión institucional más secreto de worker; el gateway revalida antes de publicar y descargar. Retiro/corrección revoca emisiones acumulativas transaccionalmente y borra la instantánea; una tarea reintenta el borrado físico. Descargas repetidas reutilizan bytes. Migración local `1790625600_document_emissions.js`; VPS sin cambios. Worker desplegable, cola, lotes y pruebas de recuperación de almacenamiento siguen pendientes. Contrato operativo en `docs/gradebook-pdf-emission.md`.

## Emisión por curso y ZIP implementados en desarrollo

La revisión institucional incorpora «Generar PDFs / ZIP del curso». Consulta los visados actuales, prepara secuencialmente los PDFs individuales y expone las exclusiones por alumno; permite descargar juntos los preparados aunque el grado tenga revisiones pendientes. El ZIP se arma en memoria a partir de emisiones persistidas y protegidas, revalidando huella, curso y versión antes de entregar. Los nombres coincidentes reciben sufijos para no sobrescribirse al extraer. Cerrar interrumpe la preparación del cliente; reintentar reutiliza las emisiones vigentes. No hay cola durable de lotes.

El contrato completo y el procedimiento de prueba están en `gradebook-pdf-emission.md`. No se agregaron colecciones ni hooks y no se modificó producción. Generación individual y masiva siguen dependiendo del motor local Vite; el despliegue productivo, segundo ciclo real y fuentes de cierre anual continúan pendientes. Validación: lint, build, 13 pruebas automatizadas y descarga real de un ZIP de dos boletines de 13 páginas, con exclusiones explícitas de tres alumnos sin visado.

## Segundo ciclo documental habilitado

El adaptador admite las etiquetas de segundo ciclo con número explícito 1–10 y concepto, independientemente del peso de orden. La malla utiliza 11 materias y genera 14 páginas A4; conserva el diseño de número en línea separada. Los cuatro cursos 4.º–7.º quedaron vinculados a la escala nueva en desarrollo con autorización del usuario. Las notas previas no se convirtieron: el usuario las recargará para realizar la prueba operativa con visados reales. «No corresponde» sin número está soportado cuando se agregue al catálogo. Pasan 15 pruebas automatizadas, incluida generación Edge de segundo ciclo; continúan pendientes las fuentes anuales y el motor en producción. Detalles en `gradebook-pdf-emission.md`.

## Estado de publicacion PDF (29 de septiembre de 2026)

La elegibilidad acumulativa, instantaneas y almacenamiento protegido estan desplegados en PocketBase productivo. El generador Node/Chromium corre como servicio independiente `cys-pdf` en el VPS; Caddy publica las rutas PDF con sesion y origen permitido. Los botones individual y ZIP se habilitan tambien en el build productivo. Desarrollo y produccion comparten plantilla, adaptador y middleware. La migracion de catalogo de segundo ciclo se aplico en ambos entornos sin copiar datos operativos. Las fuentes anuales siguen pendientes. El procedimiento, respaldo y verificaciones quedan en `gradebook-pdf-emission.md`; la publicacion del frontend se realiza mediante PR dev -> master.

## Ingesta y consolidación del dataset de estudiantes (29 de septiembre de 2026)

Se adaptó el modelo de datos para centralizar el contacto familiar en `responsables` (desdoblando `dni_tipo` y `dni_numero`, eliminando `alumnos.telefono` e incorporando `alumnos.localidad`). El vínculo en `alumno_responable` prioriza 'Padre' como valor por defecto. La ingesta masiva desde Google Sheets consolida los registros históricos y mid-cycle de 2026 mediante un pipeline determinístico con modo dry-run y execute (`scripts/ingest-students.mjs`). El procedimiento operativo, reglas de sanitización y trazabilidad relacional están documentados canónicamente en `docs/student-dataset-ingestion.md`.

## Paginación y filtrado server-side en Directorio de Alumnos (30 de septiembre de 2026)

El Directorio de Alumnos (`/app/alumnos`) implementa paginación server-side de 50 registros por página, resolviendo la desconexión previa donde los filtros de grado y estado se aplicaban en memoria sobre el primer segmento devuelto:
- `alumnoService.getList` compone consultas de filtrado sobre PocketBase combinando búsqueda textual multi-término, relación inversa de curso (`inscripciones_via_alumno_id.curso_id.nombre ~ "${grade}°"`) y condición de cursada (`inscripciones_via_alumno_id.estado`).
- Las métricas de cabecera (`regulares`, `bajas`, `total`) se computan en paralelo en el servidor mediante `alumnoService.getCounts` con proyección mínima (`fields: 'id'`), reflejando la totalidad escolar o el subconjunto acotado por grado y búsqueda activa.
- La navegación por páginas se reinicia a 1 ante cualquier cambio en los filtros de búsqueda, grado o estado.
- La paginación y el resumen de registros totales aplican de forma consistente tanto en la vista de Tabla como en la vista de Tarjetas (Grid).

La UX de PDFs muestra la disponibilidad para descargar: el modal del curso inicia la obtención automáticamente al abrirse y permite Actualizar PDFs, informa PDF listo o Falta visar, sin columna Detalle ni distinción entre archivos nuevos y reutilizados. El resumen cuenta los PDFs listos; Descargar PDFs tiene actividad independiente y entrega un archivo ZIP. La descarga individual informa sólo el inicio de descarga. El worker obtiene el resultado real del publicador y lo transmite en X-CYS-PDF-Result, sin inferencias por duración. Los endpoints y controles de vigencia permanecen iguales.

## Dominio institucional vigente

El frontend principal es https://www.creceryser.edu.ar; el dominio raíz redirige mediante 308 y el alias anterior de Vercel continúa accesible. PocketBase conserva su origen alumnos-api.duckdns.org. El worker PDF autoriza ambos dominios institucionales y el alias de Vercel; deploy/configure-pdf-origins.py permite actualizar la lista con respaldo y rollback sin modificar claves ni datos académicos. Los enlaces docentes se construyen con el origen actual y las sesiones institucionales son independientes por dominio. El procedimiento y la auditoría de correo se documentan en docs/vercel-deployment.md.

## Continuación operativa del 4 de octubre

La inscripción de alta tardía de segundo grado ya está confirmada B2–B4 y la nómina de B2 tiene diez alumnos; B1 conserva diez visados y B2 sigue sin evaluaciones. El fallo de preservación de datos en el formulario segmentado de alumnos (`AlumnoFormModal.tsx` y `AlumnoList.tsx`) fue resuelto: montaje garantizado con `forceRender: true` en todas las pestañas, fusión completa de campos y salvaguarda estricta de preservación de valores preexistentes ante campos omitidos. Se expuso el estado de cursada evaluable en el modelo `Alumno` y se incorporaron insignias de estado en el listado y fichas de estudiantes. Todas las suites automatizadas de pruebas (`test-evaluable-scope-http.cjs`, `test-document-adapter.cjs`, `test-batch-modal.cjs`, `test-school-calendar-dates.cjs`) fueron verificadas con éxito. Detalle canónico en `docs/salvaguardas-continuacion.md`.

## Registro administrativo y cambios de escuela (Página 14 del boletín) — 6 de octubre de 2026

Se implementó el soporte completo de registro administrativo y cambios de escuela en la cursada del alumno:
- Migración `pb_migrations/1790860000_school_transfer_and_administrative_records.js` añade en `inscripciones` los campos: `escuela_inicial` (text), `fecha_ingreso_inicial` (date), `fecha_egreso_inicial` (date), `cambios_escuela` (json) y `cambio_domicilio` (text). El esquema canónico `pb_schema.json` fue actualizado.
- El gateway de PocketBase (`pb_hooks/lib/teacherAccess.js`) gestiona la serialización y persistencia de pases (`transferRecords`), incluye los campos en la instantánea documental y en la consulta de cursada, e invalida la caché de PDFs emitidos al modificarse los datos de cursada.
- Guarda de integridad para PDF (`documentDataIssues`): los alumnos con cursadas parciales (`desde > 1` o `hasta < 4`) exigen escuela de origen y registro de pase válido antes de permitir la emisión del boletín, previniendo documentos impresos incompletos.
- Adaptador y render de plantilla (`documentSnapshot.adapter.ts`, `TermClosingPage.tsx`, `AnnualPages.tsx`):
  - Observaciones bimestrales: unifica el renderizado de `---` de forma centrada (horizontal y verticalmente) tanto para bimestres futuros por plantilla como para cierres confirmados con observaciones vacías.
  - Síntesis Conceptual: centra `---` vertical y horizontalmente cuando el campo no posee texto confirmado.
  - Registro administrativo (Página 14): rellena sistemáticamente con `---` todos los campos no informados (escuela inicial, fechas, pases, domicilio, teléfono) para resguardar la integridad del documento oficial e impedir agregados manuales en papel.
- Experiencia directiva: `CursadaModal` incorpora campos administrativos y lista dinámica de pases (hasta 4) con panel desplegable reactivo. `DocumentReadinessAlert` provee el botón de acceso directo "Completar cursada y pases" para editar y resolver faltantes sin salir de la revisión del boletín. `AlumnoDetailModal` visualiza el resumen de pases y escuela de origen en la pestaña de cursada.
