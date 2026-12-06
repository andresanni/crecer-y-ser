# Registro de Arquetipos UX y Gobernanza de Paridad

Actualizado: 6 de diciembre de 2026.

## 1. Propósito

A medida que Crecer y Ser incorpora dominios con dinámicas operativas hermanas —en particular **Boletines de Primaria** y los tres ciclos de **Informes de Maestras** (`CICLO_FINAL`, `PRIMER_CUATRIMESTRE`, `PRIMER_BIMESTRE`), además de **Asistencias**— el código fuente conserva separación por dominio (*Vertical Slicing*), pero **el usuario debe percibir un único sistema coherente**.

Este documento es la fuente de verdad compartida entre desarrolladores y agentes para:

1. **Declarar vínculos fuertes de UX** entre pantallas que no comparten código fuente pero sí comparten dinámica de usuario.
2. **Evitar la deriva visual ("efecto Frankenstein")** mediante un **Gate de Paridad** obligatorio antes de cerrar cambios en arquetipos compartidos.
3. **Guiar auditorías de arquitectura en ambos sentidos**: decidir con criterios objetivos cuándo **unificar/promover** una pieza hacia `src/shared/` y cuándo **ramificar/desacoplar** una variante porque los requerimientos del dominio cambiaron.

> Este registro complementa `docs/ux-modernization.md` (identidad visual, layouts, paleta y primitivas) y `frontend_guidelines.md` (convenciones técnicas y *Vertical Slicing*), sin duplicar sus reglas.

---

## 2. Modelo de Abstracción en 3 Niveles (Unificar ↔ Ramificar)

Cada dinámica compartida se clasifica en uno de tres niveles de abstracción. La evolución es **bidireccional**: un arquetipo puede subir de nivel cuando se consolida o bajar de nivel si los requerimientos de un dominio divergen lo suficiente.

| Nivel | Nombre | Cómo opera | Cuándo elegirlo |
| :--- | :--- | :--- | :--- |
| **Nivel 1** | **Paridad por Contrato** | Cada módulo conserva sus propios componentes, pero suscribe a las invariantes UX de este registro y pasa por el Gate de Paridad. | Dinámicas con lógica de dominio distinta o aún en maduración, donde una abstracción temprana generaría acoplamiento artificial. |
| **Nivel 2** | **Shell Visual Compartido (`src/shared/`)** | Se extrae únicamente la carcasa estructural/responsive con *slots* (`ReactNode` / props de presentación), sin importar modelos ni servicios de negocio. Ejemplos vigentes: `NavigationCard`, `FormModal`, `SectionLayout`. | Cuando una misma mejora visual/responsive ya se aplicó o tuvo que replicarse 2+ veces entre módulos hermanos y la estructura visual es estable. |
| **Nivel 3** | **Motor / Infraestructura Compartida** | Se comparten flujo, lógica técnica y componentes completos parametrizados por adaptador o fuente de datos. Ejemplo vigente: `src/shared/pdf/` (`SharedDownloadPdfButton`, `SharedBatchPdfModal`). | Cuando tanto la UX como la mecánica operativa/técnica son idénticas y sólo varían los endpoints o metadatos del dominio. |

### Criterios de Auditoría Bidireccional

#### Cuándo promover / unificar (Nivel 1 → Nivel 2 o 3)
- Se replica el mismo ajuste visual, de accesibilidad o responsive por **segunda vez** entre módulos suscriptos al mismo arquetipo.
- Dos módulos mantienen bloques CSS prácticamente espejados para resolver la misma zona (por ejemplo, encabezados públicos, barras sticky o docks flotantes).
- Se incorpora una nueva feature hermana (como `PRIMER_CUATRIMESTRE` o `PRIMER_BIMESTRE`) que multiplicaría el costo de replicación manual.
- La pieza puede expresarse como **componente contenedor con *slots*** sin importar tipos de PocketBase ni reglas pedagógicas.

#### Cuándo ramificar / desacoplar (Nivel 2/3 → Nivel 1, o excepción documentada)
- Un componente compartido empieza a acumular banderas condicionales por dominio (`if (mode === 'boletin') ... else if (mode === 'informe')`) que oscurecen el código o vuelven frágiles los cambios.
- Los requerimientos pedagógicos u operativos de un dominio cambian su modelo de interacción principal (por ejemplo, carga por matriz masiva vs. carga ficha por alumno) y forzar el mismo componente perjudica la tarea.
- Al ramificar un componente o una regla, **no se pierde el vínculo**: se actualiza su nivel en este registro, se documenta qué invariantes siguen compartiéndose (paleta, tipografía, estados, accesibilidad, jerarquía) y qué parte pasa a ser variante intencional de dominio.

---

## 3. Protocolo Operativo: Gate de Paridad para Agentes

Toda tarea que modifique archivos listados en la Sección 4 debe cumplir estas tres etapas:

1. **Verificación previa (antes de diseñar o editar)**:
   - Identificar si algún archivo objetivo pertenece a un arquetipo registrado.
   - Revisar sus **Invariantes UX** y sus **Variantes válidas** para no introducir divergencias accidentales ni sobreescribir diferencias intencionales.
2. **Chequeo de paridad al validar la feature piloto (antes del commit final, push o PR)**:
   - Una vez que el usuario valida la mejora en la feature piloto, el agente **debe preguntar explícitamente** si corresponde propagar el cambio, nombrando el arquetipo y los módulos hermanos afectados:
     > *«Chequeo de paridad UX — Arquetipo `[ID - Nombre]`: esta mejora impacta un patrón compartido con `[Módulo hermano (Archivo.tsx)]`. ¿Cómo preferís continuar?*
     > *1. Replicar la mejora en el módulo hermano dentro de esta misma rama/PR.*
     > *2. Promover la pieza visual a un shell compartido en `src/shared/`.*
     > *3. Mantenerla sólo acá y registrarla en la tabla de paridad pendiente (o como variante exclusiva de dominio).»*
3. **Actualización del registro en el mismo cambio**:
   - Si se replica, se promueve a `src/shared/`, se acuerda una variante exclusiva o se deja pendiente, se actualiza la tabla correspondiente en este documento en el mismo commit/PR.

---

## 4. Catálogo de Arquetipos Compartidos

### Arquetipos ya unificados (Referencia de Niveles 2 y 3)

| ID | Arquetipo | Nivel | Fuente canónica | Módulos consumidores |
| :--- | :--- | :--- | :--- | :--- |
| `UX-01` | Selección de período / instancia operativa | Nivel 2 | `src/shared/components/NavigationCard.tsx` | Boletines (`SeleccionBimestrePage.tsx`), Informes (`SeleccionTipoInformePage.tsx`), Asistencias (`AsistenciasPage.tsx`), Descargas masivas (`SeleccionHitoDescargaPage.tsx`) |
| `UX-02` | Formularios en modal y flujos secuenciales | Nivel 2 | `src/shared/components/FormModal.tsx` | Alumnos, Inscripciones, Boletines, Informes, Asistencias |
| `UX-03` | Generación y descarga PDF individual, por módulo y paquetes completos de curso | Nivel 3 | `src/shared/pdf/` (`SharedDownloadPdfButton.tsx`, `SharedBatchPdfModal.tsx`, `pdfZipBuilder.ts`, `pdfDirectoryWriter.ts`) | Boletines (`DownloadBulletinButton.tsx`, `BatchDocumentModal.tsx` — usa el slot genérico opcional `pendienteEtapa` para la 2.ª etapa de asistencias B4), Informes (`DownloadInformeButton.tsx`, `BatchInformeModal.tsx`), Descargas masivas (`PaqueteCursoModal.tsx`) |

---

### `UX-04` — Portal Público de Carga Docente (Magic Link)
- **Nivel actual**: Nivel 2 (`PublicPortalHeader` y `StatePanel` en `src/shared/ui/`) para el encabezado institucional y los estados iniciales/vacíos; Nivel 1 (Paridad por Contrato) para la carga de datos de cada dominio.
- **Módulos suscriptos**:
  - **Boletines**: `src/modules/boletines/components/CargaDocentePublicaPage.tsx`
  - **Asistencias Finales B4**: `src/modules/boletines/components/CargaAsistenciasB4PublicaPage.tsx` (+ `.module.css`) — variante tabular de carga rápida (3 campos numéricos por alumno) exclusiva de 4.° bimestre en `/carga-asistencias`.
  - **Informes** (`CICLO_FINAL`, `PRIMER_CUATRIMESTRE`, `PRIMER_BIMESTRE`): `src/modules/informes/components/CargaInformePublicaPage.tsx` (+ `.module.css`)
- **Invariantes UX obligatorios**:
  - Encabezado institucional con identidad azul, escudo circular (`/escudo-circular.png`), identificación clara del docente y resumen visible del alcance (curso/turno/período o materia/ciclo).
  - Adaptación mobile obligatoria sin desbordes horizontales (`<= 767px` y `<= 480px`), preservando legibilidad y jerarquía del encabezado.
  - Estados claros y consistentes para enlace inválido/revocado, entrega ya realizada, carga inicial y errores de red sin exponer detalles técnicos internos.
  - Entrega atómica por curso/grado con confirmación explícita previa e invalidación inmediata del acceso correspondiente.
  - **Notificaciones toast no obstructivas (`BottomToastScope` en `src/shared/components/`)**: las tres rutas públicas (`/carga`, `/carga-asistencias` y `/carga-informe`) se envuelven en `BottomToastScope`, que ancla los mensajes de `App.useApp().message` en la parte inferior centrada (con elevación automática por encima de `[data-cys-floating-dock="true"]` tanto en escritorio como en mobile, y soporte de `prefers-reduced-motion`). Así, los avisos de *"cambios guardados"* nunca tapan la barra sticky superior (`Anterior` / selector de alumno / `Siguiente`) durante la carga secuencial.
- **Variantes válidas por dominio**:
  - **Boletines**: alcance fijo `1 curso × 1 período`; sin selector de grados.
  - **Informes (`CICLO_FINAL` / `PRIMER_CUATRIMESTRE`)**: soporte para set multi-grado (`cursoIds`) en un mismo enlace, con selector de grado/sala activo, indicador de progreso por curso y entrega independiente. En `CICLO_FINAL` admite además salas de Nivel Inicial (Educación Física, Inglés y Música) combinables con grados primarios en un mismo enlace, adaptando el rótulo del selector (`Salas asignadas` / `Salas y grados asignados`) y mostrando `J.C` como turno.
  - **Informes (`PRIMER_BIMESTRE`)**: alcance de 1 curso de maestra de grado (`materia_id = null`), con la misma base del portal de informes.

---

### `UX-05` — Editor / Libreta por Alumno (Carga Docente y Revisión Directiva)
- **Nivel actual**: Nivel 2 para la barra superior fija (`StickyStudentBar`) y el dock de cambios pendientes (`PendingChangesDock` en `src/shared/ui/`); Nivel 1 (Paridad por Contrato) para la grilla de criterios/ítems propia de cada dominio.
- **Módulos suscriptos**:
  - **Boletines**: `src/modules/boletines/components/VistaPorAlumno.tsx` (+ `.module.css`)
  - **Informes** (`CICLO_FINAL`, `PRIMER_CUATRIMESTRE`, `PRIMER_BIMESTRE`): `src/modules/informes/components/VistaInformePorAlumno.tsx` (+ `.module.css`)
- **Invariantes UX obligatorios**:
  - **Editor único por dominio**: carga docente y revisión directiva comparten el mismo componente editor, diferenciados exclusivamente por `AccessPolicy` y `DataSource`.
  - **Barra sticky del alumno**: siempre visible al desplazarse (`z-index: 105`, por encima del dock flotante y debajo de modales/drawers y toasts); incluye navegación `Anterior` / `Siguiente` en orden alfabético español (sin salir del curso), selector/identidad del alumno con truncado limpio en mobile, y acciones contextuales según modo (progreso/guía/envío en docente; `VISADO` / `SIN VISAR`, botón `Visar / Quitar visado` y `Descargar PDF` en dirección). Todo popover o dropdown desplegado desde la barra sticky se monta dentro de la propia barra (`getPopupContainer`) sin `autoFocus` nativo que dispare saltos de scroll al inicio (en escritorio el foco usa `focus({ preventScroll: true })`; en dispositivos táctiles no fuerza teclado).
  - **Notificaciones toast no obstructivas (`BottomToastScope` en `src/shared/components/`)**: tanto los portales públicos (`UX-04`) como la revisión directiva (`PlanillaCalificacionesPage`, `RevisionInformePage`, `RevisionAsistenciasB4Page`) y la matriz mensual (`CargaAsistenciaMatrix`) envuelven sus formularios con `BottomToastScope` para anclar `App.useApp().message` en la parte inferior centrada (elevándose sobre `.cys-floating-action-bar` y `[data-cys-floating-dock="true"]`) sin tapar la barra sticky ni los botones de navegación o visado.
  - **Revisión directiva segura**: vista de solo lectura por defecto; edición controlada con `Guardar` / `Descartar` locales; prohibido cambiar de alumno o recargar silenciosamente mientras haya modificaciones pendientes sin guardar.
  - **Experiencia mobile táctil**: en `<= 575px`, las filas de criterios/ítems se apilan verticalmente con controles táctiles amplios (`>= 38–44px`), el dock flotante inferior de cambios pendientes ocupa ancho completo y los drawers auxiliares se adaptan a `100vw`.
  - **Ayudas orientativas no bloqueantes**: en revisión directiva, las sugerencias usan un tono suave (índigo con `<BulbOutlined />`), nunca bloquean el visado ni la emisión PDF y permanecen ocultas en la vista docente.
  - **Observaciones PPI estructuradas en portales docentes (`/carga` y `/carga-informe`)**: en modo docente se reemplaza el texto libre de `Observaciones` por un switch explícito (*"Incluir observación de adecuación curricular (PPI)"*) con vista previa de solo lectura del texto exacto que figurará en el PDF; persiste texto plano en la columna `observaciones` (sin migraciones y compatible con historial previo) y mantiene edición de texto libre para Dirección en revisión directiva.
- **Variantes válidas por dominio**:
  - **Boletines**: grilla de materias con 5 criterios cada una + Calificación General + `PPI` + historial compacto de bimestres anteriores + tarjeta de Asistencias/Observaciones (en B4: Observaciones + Síntesis Conceptual Anual, aislando asistencias a Tiempo 2) + Apoyos e Integración + edición atómica por materia (una tarjeta a la vez). En observaciones docentes (`ObservacionPpiSelector`), permite seleccionar 1..N grados adecuados desde `1°` hasta el grado actual inclusive.
  - **Informes (`CICLO_FINAL`)**: plantilla de ítems por materia especial (planos o en bloques) + leyenda de escala + semáforo orientativo y filtro `Ver solo ítems a observar` en revisión + `Desempeño General` obligatorio según ciclo + `observaciones` opcional con switch estático de respaldo PPI en portal docente (`ObservacionPpiInformeToggle`, sin selección de grados).
  - **Informes (`PRIMER_CUATRIMESTRE` y `PRIMER_BIMESTRE`)**: 26 ítems fijos de conducta (`SIEMPRE | A VECES | NUNCA`) + `observaciones` en hoja 2, sin `Desempeño General`.

---

### `UX-06` — Tablero Directivo de Seguimiento por Grado (Progreso, Etapa y Realtime/SWR)
- **Nivel actual**: Nivel 2 para primitivas visuales (`src/shared/ui`: `DataTableCard`, `ContextBanner`, `FilterBar`, `CourseExpandTrigger`, `CourseBadge`, `ProgressCell`, `StageTag`, `RefreshSyncButton`, `StatePanel`) y Nivel 1 (Paridad por Contrato) para la coordinación SWR + Realtime de cada dominio.
- **Módulos suscriptos**:
  - **Boletines**: `src/modules/boletines/components/MonitoreoProgresoPage.tsx`, `src/modules/boletines/components/AsistenciasB4Dashboard.tsx`, `src/modules/boletines/store/gradebookDashboardStore.ts`, `src/modules/boletines/hooks/useGradebookRealtime.ts`
  - **Informes** (`CICLO_FINAL`, `PRIMER_CUATRIMESTRE`, `PRIMER_BIMESTRE`): `src/modules/informes/components/TableroInformesPage.tsx`, `src/modules/informes/store/informesDashboardStore.ts`, `src/modules/informes/hooks/useInformesRealtime.ts`
- **Invariantes UX obligatorios**:
  - **Etapas autoritativas del servidor**: el estado operativo (`PENDIENTE_CONFIGURACION`, `PENDIENTE_EMISION`, `CARGA_DOCENTE`, `CARGA_PAUSADA`, `REVISION_DIRECTIVA`, `LISTO_PARA_PDF`) proviene del backend y nunca se deduce de porcentajes.
  - **Separación de columnas y acción única**: progreso de llenado docente y progreso de revisión directiva (visados) presentados por separado; cada fila ofrece una única acción primaria acorde a la etapa (gestor de enlaces antes de la entrega; abrir revisión después).
  - **Tablero limpio (sin controles de nómina ni alertas pedagógicas)**: reservado exclusivamente al seguimiento de llenado, etapas y visado; no incluir switches de edición de nómina, avisos de *"cursadas por confirmar"* ni sugerencias académicas. La definición de qué alumnos participan en Boletines e Informes se centraliza en la pestaña dedicada **`4. Evaluaciones`** de la ficha del alumno (`/app/alumnos`), priorizando control manual explícito de Dirección por sobre reglas automáticas basadas en fechas de ingreso/egreso. Para evitar ceguera operativa durante el llenado, hacer clic en la insignia del curso/sala despliega *in situ* (`CourseRosterExpandPanel` en `src/shared/components/`) una vista de solo lectura con los alumnos incluidos (y su estado `Completo`/`Pendiente`), los excluidos griseados al pie y el acceso `Ficha` directo hacia `4. Evaluaciones`.
  - **Caché SWR y revalidación sin parpadeo**: al volver desde la vista de un curso/informe se renderiza el último snapshot en 0 ms sin `<Spin>` bloqueante; el botón de actualización indica actividad y punto discreto (`pending`) ante eventos Realtime; las lecturas usan control secuencial monotónico (`latestRequestSeq`) y conservan el último resumen válido si una revalidación falla.
- **Variantes válidas por dominio**:
  - **Boletines**: carga desacoplada en 2 etapas (`/etapas/:periodoId` + `/progreso/:periodoId`) y 7 filas directas por bimestre (solo Primaria). Tanto los 4 bimestres evaluables como la marca de Alta Tardía (`es_alta_tardia`) y los pases/datos administrativos de Hoja 14 se administran de forma unificada en `4. Evaluaciones` (`ParticipacionEvaluativaPanel.tsx`), mientras que las bajas se registran mediante el flujo dedicado `DarDeBajaModal.tsx` (el antiguo `CursadaModal` fue eliminado). Ver matriz completa en `docs/enrollment-exceptions-policy.md`.
  - **Informes (`CICLO_FINAL` / `PRIMER_CUATRIMESTRE`)**: selector superior por Materia Especial sobre `FilterBar` (conservado en store SWR por ciclo y tipo) y acción secundaria para editar `nombre` y `apellido` de la docente. En `CICLO_FINAL`, las asignaturas habilitadas para Jardín (Educación Física, Inglés y Música) muestran primero las salas de Nivel Inicial bajo el encabezado `SALA / GRADO`; tanto salas (`KINDERGARTEN_PALETTE`) como grados primarios (`GRADE_PALETTE`) renderizan su identidad de color propia mediante `CourseBadge` / `CourseExpandTrigger` (`src/shared/utils/courseVisuals.ts`).
  - **Informes (`PRIMER_BIMESTRE`)**: 7 filas directas por grado sin selector de materia especial.

---

### `UX-07` — Vista General del Curso en Revisión Directiva
- **Nivel actual**: Nivel 2 para la tarjeta de alumno (`src/shared/components/ReviewStudentCard.tsx`), el sub-encabezado (`ContextBanner`), el botón de recarga (`RefreshSyncButton`) y los estados de carga/vacío (`StatePanel` en `src/shared/ui`); Nivel 1 (Paridad por Contrato) para el contenedor y barra de filtros rápidos del curso.
- **Módulos suscriptos**:
  - **Boletines**: `src/modules/boletines/components/RevisionCursoOverview.tsx` (+ `.module.css`) y `src/modules/boletines/components/PlanillaCalificacionesPage.tsx`
  - **Informes** (`CICLO_FINAL`, `PRIMER_CUATRIMESTRE`, `PRIMER_BIMESTRE`): `src/modules/informes/components/RevisionInformePage.tsx` (+ `.module.css`)
- **Invariantes UX obligatorios**:
  - **Orden y simplicidad del listado**: alumnos en orden alfabético español por apellido y nombre, conservando su número de orden; sin buscador de texto ni párrafos introductorios redundantes.
  - **Barra superior unificada**: botón de generación de PDFs del curso a la izquierda acompañado por filtro rápido `Segmented` (`Todos`, `Con sugerencias / atención`, `Pendientes de visado`), y etiqueta de progreso de visados a la derecha, con ajuste limpio en pantallas estrechas.
  - **Jerarquía de fila (`ReviewStudentCard`)**: tarjeta semántica compartida sin botones anidados; identidad del alumno + indicadores orientativos clicables para abrir el detalle en la zona izquierda/central, y zona derecha dedicada para el botón interactivo de visado (`Sin visar` / `Visado`) y el botón de flecha de apertura (`→`).
  - **Visado rápido desde el listado**: visar un alumno completo/incorporado desde la tarjeta se ejecuta en **1 clic directo** sin abrir la libreta ni modal (sin restricciones por sugerencias o ítems a observar); quitar el visado desde la tarjeta solicita confirmación mediante `Popconfirm` compacto. La respuesta autoritativa del gateway actualiza inmediatamente la revisión local y el contador de visados sin desmontar la vista ni reiniciar el filtro activo, bloqueando nuevas pulsaciones de visado mientras la operación está en vuelo. Los alumnos incompletos (`!completo` en Informes) o no incorporados (`Sin incorporar` en Boletines) muestran insignia pasiva con tooltip explicativo.
  - **Estado vacío por filtro**: cuando un filtro rápido no devuelve resultados, ofrecer botón directo para volver a `Todos`.
  - **Alumnos excluidos de la nómina (solo Dirección)**: al final de la vista del curso se muestra una sección separada y griseada (*"No incluidos en este bimestre (N)"* / *"No incluidos en la nómina de este informe (N)"*) con los inscriptos del curso excluidos de esa instancia. No se contabilizan en totales, porcentajes ni filtros, no son editables desde la revisión y ofrecen acceso directo `Ver en ficha` hacia `/app/alumnos?alumno=<id>&inscripcion=<enrId>&seccion=evaluaciones`. Los portales docentes (`/carga` y `/carga-informe`) nunca muestran alumnos excluidos.
- **Variantes válidas por dominio**:
  - **Boletines**: advertencias documentales de legajo/apoyos/pases (`Faltan datos para PDF`), bifurcadas exclusivamente en 4.° bimestre respecto del aviso informativo azul de 2.ª etapa de asistencias finales (`origen: 'asistencias_b4'`, propio del desglose en dos tiempos al cierre del ciclo lectivo para optimizar tiempos de visado), sincronización de matrículas incorporadas tras la entrega, y sugerencias basadas en promedio de criterios y cambios de `PPI`.
  - **Informes**: Desempeño General abreviado (en `CICLO_FINAL`), semáforo compacto de ítems, sugerencias de disonancia y acceso rápido a editar datos de la docente responsable.

---

### `UX-08` — Gestor de Enlaces Mágicos Docentes
- **Nivel actual**: Nivel 1 (Paridad por Contrato) sobre shell Nivel 2 (`FormModal`).
- **Módulos suscriptos**:
  - **Boletines**: `src/modules/boletines/components/GestorEnlacesModal.tsx` (+ `.module.css`)
  - **Asistencias Finales B4**: `src/modules/boletines/components/GestorEnlacesAsistenciasB4Modal.tsx` — gestor exclusivo sobre `FormModal` para enlaces de `/carga-asistencias` en 4.° bimestre.
  - **Informes** (`CICLO_FINAL`, `PRIMER_CUATRIMESTRE`, `PRIMER_BIMESTRE`): `src/modules/informes/components/GestorEnlacesInformesModal.tsx` (+ `.module.css`)
- **Invariantes UX obligatorios**:
  - Construido sobre `FormModal` con reinicio de sesión vía `useModalSessionKey` y foco de validación vía `focusFirstFormError`.
  - Operaciones consistentes para enlaces vigentes: emitir, recuperar/copiar enlace sin rotarlo, compartir, regenerar (reemplazando secreto previo con confirmación) y eliminar (conservando borrador sin acceso docente).
  - El secreto en claro permanece exclusivamente en memoria durante la acción de copiar/compartir; nunca se persiste ni se muestra en logs.
  - Bloqueo claro de emisión para cursos ya entregados (`CONTROL_DIRECTIVO` / `REVISION_DIRECTIVA` / `LISTO_PARA_PDF`).
- **Variantes válidas por dominio**:
  - **Boletines**: selección de 1 curso + 1 período y campo único `docenteNombre`.
  - **Informes — Áreas Especiales (`CICLO_FINAL` y `PRIMER_CUATRIMESTRE`)**: selección múltiple de cursos (`cursoIds`) mediante fila compacta de checks (`GradeSetSelector`), selector de materia especial, y captura obligatoria separada de `docenteNombre` y `docenteApellido` para el pie del PDF en un formulario compacto de 2 filas. En `CICLO_FINAL`, cuando la materia aplica a Jardín, `GradeSetSelector` agrupa una fila superior de Nivel Inicial y la fila de 7 columnas de Nivel Primario, filtrando las salas automáticamente al cambiar de materia (variante exclusiva de dominio; Boletines excluye Nivel Inicial).
  - **Informes — Maestras de Grado (`PRIMER_BIMESTRE`)** *(ramificación implementada hacia el modelo simple de Boletines)*: emisión estricta de **1 enlace por grado** (`<Select>` simple de un único `cursoId` sin `GradeSetSelector` ni materia especial en `GestorEnlacesInformesModal.tsx`, y rechazo explícito de `rawCourseIds.length > 1` en `issue` de `pb_hooks/lib/teacherReports.js`). Conserva `docenteNombre` y `docenteApellido` separados en una única fila para satisfacer el pie de firma del PDF y `reportDocumentPreparation`.

---

## 5. Auditoría Inicial de Divergencias y Deuda de Paridad

Estado relevado el 23 de noviembre de 2026 como línea base para futuras iteraciones y auditorías:

| Arquetipo | Divergencia observada hoy | Tipo | Acción recomendada al volver a tocar el área |
| :--- | :--- | :--- | :--- |
| `UX-05` | **Barra sticky de alumno**: promovida a shell Nivel 2 (`StickyStudentBar` en `src/shared/ui/`) con `forwardRef` para `getPopupContainer`, acento cromático sutil del curso activo (`accentColor`) y disposición responsive unificada de `Anterior` / selector / `Siguiente` / `actions` entre Boletines e Informes. | Paridad unificada implementada (Nivel 2) | Mantener el selector interno como slot de cada dominio (`Popover` en Boletines; `Select` + modal táctil en Informes). |
| `UX-05` | **Dock flotante de cambios pendientes**: promovido a shell Nivel 2 (`PendingChangesDock` en `src/shared/ui/`, con `[data-cys-floating-dock="true"]`), consumido por Boletines, Informes y Asistencias B4; se eliminó `.cys-floating-action-bar` de `src/index.css`. | Paridad unificada implementada (Nivel 2) | Usar siempre `PendingChangesDock` (`position="sticky"` o `"fixed"`) para barras inferiores de guardado. |
| `UX-04` | **Encabezado público `/carga`, `/carga-informe` y `/carga-asistencias`**: promovido a shell Nivel 2 (`PublicPortalHeader` en `src/shared/ui/`) con escudo circular `/escudo-circular.png`, degradado marino institucional y píldoras de alcance responsive. | Paridad unificada implementada (Nivel 2) | Montar todo nuevo portal docente público sobre `PublicPortalHeader`. |
| `UX-05` | **Observaciones PPI estructuradas en portales docentes**: tanto Boletines (`ObservacionPpiSelector.tsx`, con selector de grados 1..grado actual) como Informes (`ObservacionPpiInformeToggle.tsx`, switch estático SI/NO sin grados) reemplazan el texto libre de `Observaciones` en `/carga` y `/carga-informe` por un control booleano con vista previa del texto exacto, manteniendo persistencia en texto plano y edición libre para Dirección. | Paridad unificada implementada | Mantener la misma redacción de etiquetas, estructura visual de vista previa y persistencia en texto plano en ambos módulos; promover a shell en `src/shared/` si un tercer dominio adopta observaciones estructuradas. |
| `UX-06` | **Constantes de debounce Realtime y throttle de foco**: Boletines usa `1200 / 4000 / 1500 ms`; Informes usa `400 / 1500 / 5000 ms`. | Ajuste técnico menor | Evaluar unificación de umbrales o helper compartido de suscripción Realtime/SWR al implementar Fase 2 de Informes. |
| `UX-06` / `UX-07` | **Participación evaluativa unificada en la ficha del alumno (`4. Evaluaciones`) y excluidos griseados en revisión**: ambos módulos retiran por completo el control de nómina de los tableros de progreso (`MonitoreoProgresoPage` y `TableroInformesPage`) y delegan la decisión manual `SÍ / NO` a `ParticipacionEvaluativaPanel.tsx` dentro de `AlumnoDetailModal` (`GET/PUT /api/cys/directivo/inscripciones/:id/evaluaciones`). Boletines mapea sus 4 switches consecutivos sobre `inscripciones.bimestre_desde..hasta` + `cursada_estado` (`CONFIRMADA` / `SIN_CURSADA`, preservando historial productivo B1–B3, asteriscos por ingreso tardío y pases de Hoja 14); Informes persiste flags independientes por instancia en `nomina_informe_alumno` en cascada sobre todas las áreas especiales (solo `CICLO_FINAL` en Jardín). Ambos módulos muestran a los alumnos excluidos griseados al pie de la vista de revisión directiva (`alumnosExcluidos`), ocultos en portales docentes. | Paridad unificada implementada | Mantener los tableros libres de controles de nómina y conservar la separación de persistencia (`inscripciones` para Boletines vs. `nomina_informe_alumno` para Informes) bajo la misma interfaz de alumno. |
| `UX-07` | **Tarjeta de alumno, sub-encabezado y visado rápido en revisión del curso**: la fila de alumno (`ReviewStudentCard`), el banner del curso (`ContextBanner`), el botón de recarga (`RefreshSyncButton`) y los estados (`StatePanel`) se unificaron en Nivel 2 (`src/shared/ui/`), consumidos en paridad por `RevisionCursoOverview.tsx` / `PlanillaCalificacionesPage.tsx` (Boletines), `RevisionAsistenciasB4Page.tsx` (Asistencias B4) y `RevisionInformePage.tsx` (Informes). | Paridad unificada implementada (Nivel 2) | Mantener las primitivas de `src/shared/ui/` agnósticas de dominio; evaluar extraer `ReviewCourseToolbar` sólo si la barra superior suma nueva lógica duplicada. |
| `UX-08` | **Ramificación intencional en `GestorEnlacesInformesModal.tsx`**: `CICLO_FINAL` y `PRIMER_CUATRIMESTRE` usan `GradeSetSelector` multi-grado + materia especial; `PRIMER_BIMESTRE` (maestras de grado) usa `<Select>` simple de 1 grado (como Boletines) con guarda `rawCourseIds.length > 1` en `pb_hooks/lib/teacherReports.js`, conservando nombre y apellido separados para PDF. | Variante intencional implementada | Mantener esta ramificación al habilitar Fase 3 (`PRIMER_BIMESTRE`); no reintroducir selección multi-grado en `PRIMER_BIMESTRE`. |

---

## 6. Checklist para Auditorías Periódicas de Arquitectura

Ejecutar esta revisión breve antes de iniciar una nueva fase mayor (por ejemplo, Fases 2 y 3 de Informes o un nuevo módulo operativo) o cuando se acumulen 3+ entradas en la tabla de divergencias:

1. **Detección de unificaciones**: ¿Qué arquetipos de Nivel 1 recibieron cambios duplicados en las últimas iteraciones y ya tienen una forma estable lista para pasar a Nivel 2 (`src/shared/`)?
2. **Detección de ramificaciones**: ¿Algún componente en `src/shared/` acumuló demasiadas ramas condicionales por dominio y conviene bajarlo a Nivel 1 o dividirlo en primitivas más pequeñas?
3. **Limpieza de deuda**: ¿Qué ítems de la Sección 5 ya se resolvieron o pasaron a ser variantes intencionales de dominio?
4. **Cobertura de nuevos módulos**: ¿Cada nueva pantalla operativa creada en el período quedó asociada a un arquetipo existente o dio origen a uno nuevo?
