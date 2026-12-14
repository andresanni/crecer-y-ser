# Estrategia de emisión de boletines PDF

Documento iniciado el 28 de septiembre de 2026. Conserva la propuesta inicial y el historial de evolución del sistema. A partir de noviembre de 2026 (migración `1792600000_removed_pdf_emissions_storage.js`), la persistencia en disco de archivos PDF y las colecciones `emisiones_boletin` y `emisiones_informe` fueron completamente eliminadas en favor de una **generación 100% en caliente (stateless) en memoria**, unificada entre Boletines e Informes de Maestras bajo `src/shared/pdf/`. La sección final detalla la arquitectura canónica vigente.

## Casos de borde: estado publicado — actualizado el 4 de octubre de 2026

### Decisiones confirmadas

El usuario confirmó conservar NO como valor inicial de apoyos y definir mediante dirección el primer y último bimestre evaluable, independientemente de las fechas administrativas. La fecha de ingreso/egreso no determina por sí sola si corresponde evaluar un bimestre. La convención aprobada y publicada usa asteriscos en criterios/calificaciones anteriores al ingreso, guiones en PPI/asistencias y aclaración de legajo en observaciones. Los posteriores al corte mantienen ---; no se crean datos académicos ficticios.

### Reglas vigentes y límites

- La preparación documental detecta identidad, tutor y apoyos faltantes antes de descargar y ofrece accesos a la corrección. El servidor revalida al obtener, publicar y descargar; el bloqueo es individual y no elimina notas ni visados.
- Dirección confirma un rango evaluable inclusivo independiente de alta/baja administrativa. Una baja participa dentro del rango; SIN_CURSADA conserva la inscripción sin exigir boletines. No se permite excluir períodos con evaluaciones, cierres o visados existentes.
- Las altas tardías requieren históricos sólo desde su primer bimestre evaluable. Confirmar el ingreso tardío confirma que la documentación anterior consta en legajo.
- Los apoyos se completan en el primer bimestre evaluable, con NO por defecto; promoción con acompañamiento en cuarto. La corrección de apoyos retira el visado y exige renovarlo; corregir identidad conserva el visado académico e invalida el PDF.
- PENDIENTE bloquea nuevas entregas, pero conserva borradores y entregas/visados anteriores. No se deducen bimestres de fechas ni notas faltantes.
- LISTO_PARA_PDF en el tablero refleja el estado académico; la preparación documental puede bloquear el PDF de un alumno.
- El cuarto bimestre sigue sin render operativo por fuentes anuales de síntesis/promoción y registro administrativo incompletas. Es una limitación previa fuera del alcance de estas salvaguardas.

Los apartados siguientes conservan evidencia cronológica de cada etapa; el estado actual de despliegue y datos está en el hito productivo al final. La base habitual local permanece intacta: las pruebas compartidas deben usar datos sintéticos aislados.

### Etapa 1A: protección documental en servidor

Publicada en producción el 3 de octubre de 2026. `buildDocumentSnapshot` rechaza con 422 los apellidos, nombres o DNI del alumno ausentes; nombres o apellidos del tutor ausentes; apoyos distintos de SI/NO; detalle vacío cuando apoyos es SI; y promoción con acompañamiento distinta de SI/NO en cuarto. Espacios y guiones solos no cuentan como texto. NO no exige detalle; promoción no se exige en primero, segundo ni tercero. Se conserva el control preexistente de tutor único y visados.

La respuesta incluye `codigo=DATOS_DOCUMENTALES_INCOMPLETOS`, mensaje operativo y lista de `faltantes` con campo, origen y bimestre de corrección. No se incorporan valores personales al diagnóstico. La interfaz existente muestra el mensaje al descargar individualmente y Revisar datos con el motivo en el lote; el resto de los alumnos puede continuar. Los accesos directos y el aviso anticipado se incorporaron en la etapa 1B, también publicada.

La misma lectura autoritativa se usa para obtener, publicar y descargar emisiones, por lo que el control también protege contra cambios durante el render y contra descargas de archivos anteriores con datos ahora incompletos. El visado académico permanece independiente: un faltante administrativo no exige deshacer la revisión de notas. Corregir apoyos mediante el gateway sí conserva su invalidación académica vigente.

No hay migraciones, cambios de valores por defecto ni escrituras de datos. El adaptador sigue admitiendo sinDato para vistas técnicas; la emisión operativa exige pasar por esta guarda del servidor. Pruebas: `node --test deploy/test-document-data.cjs deploy/test-pdf-eligibility.cjs deploy/test-pdf-emissions.cjs deploy/test-document-adapter.cjs`. Incluyen blancos, guiones, NO, SI sin detalle, corte de promoción, rechazo de instantánea y revocación de descarga de un archivo almacenado.

Validación de esta entrega: 20 pruebas automatizadas, lint y build correctos, con el warning conocido del bundle. Lectura autenticada de 12 instantáneas en PocketBase local: cinco respuestas 200 y siete bloqueadas por visados (422), sin modificar registros. Los escenarios de faltantes nuevos se ensayaron con fixtures en Node; la aceptación HTTP con datos sintéticos incompletos se completó después, como registra la etapa 1B. No se probó una interacción visual nueva porque esta etapa no modifica componentes.

### Etapa 1B: prevención y corrección contextual publicada

La revisión devuelve `preparacionDocumental` por alumno (`completa`, `alumnoId`, `faltantes`), separada de `elegibilidadPdf` y calculada dentro de la misma transacción. Se revisa identidad y apoyos incluso antes de visar. El listado señala Faltan datos para PDF y el detalle muestra los campos concretos con acciones Completar ficha, Revisar responsable y Revisar apoyos por bimestre. La descarga individual permanece deshabilitada ante faltantes o una preparación desactualizada/desconocida. El lote excluye esos alumnos y ofrece Completar datos para abrir su revisión, sin impedir el procesamiento de sus compañeros.

La selección de matrícula se conserva en la URL (`inscripcion`) junto con curso y período. El acceso al directorio abre el formulario existente en la pestaña correspondiente; carga exactamente la matrícula solicitada, sin sustituirla por otra regular o de otro ciclo. Guardar o cancelar vuelve al boletín. Ante tutor inexistente o múltiple se abre la ficha de vínculos; no se selecciona ni elimina automáticamente un responsable. La depuración de múltiples vínculos sigue siendo una operación administrativa explícita: esta entrega no agrega un editor nuevo para borrar relaciones.

Revisar apoyos desplaza al bloque existente cuando corresponde al período abierto, o navega al primer bimestre evaluable/cuarto bimestre conservando una acción Volver al boletín de origen. Si ese período no está entregado, se conserva el bloqueo institucional del workflow. Para registros antiguos sin especificar, Editar permite confirmar el NO predeterminado sin obligar a alternar artificialmente el selector. Guardar conserva la revisión esperada, la retirada de visado y la invalidación de PDFs del gateway existente.

El bloqueo es individual y documental: guardar borradores, avanzar con compañeros y visar notas sigue siendo posible. Realtime de alumnos, responsables, vínculos e inscripciones y el regreso del foco provocan una nueva consulta de preparación. No se remonta la libreta ni se reemplazan sus cambios locales por esos eventos; los accesos de corrección quedan inactivos mientras existen cambios sin guardar. Las listas que alimentan el editor conservan identidad cuando sólo cambia la preparación documental. Una lectura fallida no rehabilita una preparación anterior. El servidor continúa revalidando al obtener/publicar/descargar.

Los errores del guardado integral de ficha se propagan al formulario para evitar cerrar o volver como si la corrección hubiera terminado. Esta reutilización no convierte el servicio administrativo existente en una transacción: si falla después de alguna escritura, pueden existir cambios parciales y se debe volver a leer la ficha. La preparación y la emisión nunca se dan por completas por el mero cierre del formulario.

Validación de etapas 1A/1B: 22 pruebas entre reglas, adaptador, emisiones, lote y el ensayo HTTP/UI. `node --test deploy/test-document-readiness-http.cjs` crea desde cero una instancia PocketBase temporal con migraciones versionadas, administrador y usuario sintéticos y cuatro bimestres, exclusivamente en loopback. Comprueba 401 sin sesión, 422 por DNI/apoyos/promoción, diagnóstico previo al visado, tutor ausente/múltiple y deduplicación del mismo tutor. Edge prueba corregir apoyos con NO, retirada de visado, retorno al bimestre/alumno original, conservación de un cierre local ante cambios administrativos, cancelación y guardado de DNI desde la ficha y relectura de preparación completa. La base y proceso temporales se eliminan al terminar; no se modifican registros locales habituales ni productivos. Se inspeccionaron capturas de 1366 y 390 px. El ensayo observa un aviso de Ant Design sobre una instancia `useForm` desconectada al cerrar el formulario reutilizado bajo StrictMode, sin excepciones de página ni falla de persistencia. Lint, build y revisión de diff finales correctos; se conserva el warning conocido del bundle. Este ensayo precedió a la publicación productiva del 3 de octubre.

### Etapa 2: alcance evaluable y baja temprana publicados

La matrícula define un primer y último bimestre evaluable, inclusivos, independientemente de las fechas administrativas. Una baja con último evaluable 2 permite completar, entregar, visar y descargar primero y segundo aun después de registrar la baja; no exige tercero ni cuarto. La transición rechaza rangos que excluyan datos académicos existentes.

#### Implementación y transición

La decisión posterior del usuario exige confirmar las cursadas ambiguas antes de nuevas entregas. La migración `1790850000_enrollment_evaluable_scope.js` agrega `bimestre_desde`, `bimestre_hasta`, `cursada_estado` y `revision_cursada`. Todas las matrículas existentes quedan PENDIENTE sin inferir un rango de fechas o notas. Una matrícula nueva sin esos campos también se interpreta como pendiente. CONFIRMADA exige un rango inclusivo 1–4; SIN_CURSADA representa una inscripción sin ningún bimestre evaluable. Para continuar hasta fin de año se selecciona cuarto explícitamente; no se mantiene un extremo abierto.

Mientras está pendiente, se conserva la nómina anterior para guardar borradores; una baja pendiente no vuelve a incluirse automáticamente. Cualquier matrícula pendiente del curso/ciclo, incluso una baja, impide una nueva entrega y la respuesta identifica los alumnos que dirección debe resolver. Las entregas y visados anteriores siguen disponibles. La incorporación posterior a una entrega también exige confirmar las matrículas que se agregarán.

Con rango confirmado, una única regla determina nómina docente, permisos docentes, completitud, normalización de NO, entrega, incorporación a revisión, conteos del tablero y corte documental. Baja no excluye bimestres dentro del rango. La revisión conserva sus filas entregadas y suma sólo las matrículas evaluables del bimestre. El tablero obtiene los IDs evaluables del servidor; ya no los deduce de estado administrativo.

GET/PUT institucional de cursada leen y escriben en transacción. PUT exige revisión y fecha de actualización esperadas, rechaza intervalos inválidos o que excluyan cualquier evaluación, cierre o visado existente y no elimina datos. Baja y rango se guardan juntos. Un cambio incrementa la revisión de cursada y de las instancias del curso/ciclo, invalida emisiones acumulativas e incorpora el alcance a la huella documental. Las reglas de colección impiden escribir estos campos o pasar a/desde Baja directamente. La identidad alumno/curso/ciclo de una matrícula existente queda protegida; mover datos académicos entre matrículas requiere un procedimiento futuro explícito.

Bimestres muestra las cursadas pendientes con acceso a su confirmación individual. La ficha ofrece Bimestres evaluables por inscripción, con estado y rango visibles. El formulario de baja reutiliza el mismo modal e incluye fecha administrativa. Los campos de curso/ciclo existentes y la fecha de baja no se editan desde la ficha general. La fecha se puede corregir desde Bimestres evaluables de una matrícula Baja. El formulario conserva errores y ante conflicto o resultado incierto exige volver a cargar antes de reintentar. El docente recibe aviso al abrir el enlace y un motivo explícito al intentar entregar; puede guardar borradores. Después de cambios en la nómina debe guardar y volver a abrir el enlace para releer su alcance.

El PDF de una baja puede emitirse hasta su último bimestre evaluable. La etapa 3 implementa las altas tardías: las dependencias acumulativas comienzan en el primer bimestre evaluable confirmado; los anteriores se representan según la convención documental descrita abajo.

Pruebas: `deploy/test-evaluable-scope-http.cjs` inicia PocketBase 0.22.17 vacío y sintético en loopback; cubre permisos anónimos, reglas contra escrituras directas, baja antes de entrega, cancelación sin cursada, alta tardía, alta/baja en un mismo bimestre, falta académica dentro del rango, concurrencia, preservación de visados, invalidación de emisiones y huella. Edge prueba confirmación desde el tablero y registra una baja tras resolver un conflicto. Capturas desktop/móvil fuera del repositorio. Junto con las regresiones documentales pasan 23 pruebas; lint/build conservan el warning conocido del bundle.

Se ensayó además la migración sobre un snapshot consistente de la base local: 84 matrículas pasan a PENDIENTE, conservando exactamente todas sus columnas anteriores y los 84 alumnos, 84 responsables, 69 evaluaciones, 345 criterios evaluados, 7 cierres, 12 visados, 9 emisiones y 3 instancias. Snapshot previo: `C:/pocketbase/evaluable-scope-migration-trial/before.db`; resultado aislado: `data.db` en esa misma carpeta. El esquema versionado se exportó del backend sintético migrado.

**Aplicación actual:** producción recibió la migración y los hooks el 3 de octubre, después del ensayo aislado y respaldo. La base habitual 8090 permanece sin intervenir por indicación del usuario; antes de usarla se debe aplicar el procedimiento de entornos. Backend, frontend y worker productivos son compatibles.

#### Continuación del 2 de octubre e ingesta histórica

Se revisaron los archivos completos y se retomó la prueba UI interrumpida. El fallo intermitente era un selector de prueba que exigía un nombre accesible exacto mientras Ant Design retiraba el icono de carga; se ajustó la selección conservando la comprobación de persistencia y conflicto.

La rama `grades_bulk_import_analysis` (832b924) contiene la ingesta histórica y sus documentos `docs/gradebook-dataset-ingestion.md` y `docs/casos-borde-matricula-historica.md`. Se leyeron como referencia, sin merge ni ejecución en producción. Los datos de identidad y payloads no se duplican aquí. Según el briefing, primero quedó visado en los siete grados, tres altas desde segundo tienen la inscripción retirada y una baja fue omitida de las notas. El caso de baja requiere confirmar los bimestres evaluables; la fecha administrativa no sustituye esa decisión.

Se agregó una regresión sintética de matrícula restaurada después de la entrega: confirmar desde segundo no agrega pendientes en primero; permite incorporarla explícitamente a segundo, sin cambiar el estado ni la generación de los visados anteriores. La baja omitida, una vez confirmado un rango que contiene primero, aparece como incorporación pendiente para resolver sus notas. Restaurar las inscripciones reales, con los IDs documentados y previa verificación de existencia, será una operación posterior a la promoción del backend. No usar SIN_CURSADA para omitir una cursada real ni No Corresponde como marcador de ingreso tardío. El valor de catálogo No Corresponde con peso cero está cubierto por el adaptador.

Al retomar, la base habitual local contiene cero inscripciones y no hay proceso PocketBase activo, distinto del snapshot de 84 del 1 de octubre. El usuario confirmó que se purgaron intencionalmente las tablas operativas después de una prueba de ingesta que apuntó a loopback, y que el proceso se detuvo al reiniciar la sesión. Solicitó mantener esa base intacta y continuar las pruebas temporales sintéticas. No se aplicó la migración ni se restauró el snapshot anterior en la base habitual.

### Etapa 3: alta tardía y documento acumulativo — implementada el 2 de octubre

Los dos boletines de referencia facilitados por dirección coinciden: asterisco en criterios y calificación general anteriores al ingreso; guiones en PPI y control de asistencia; aclaración en las observaciones de cada bimestre anterior. Se conserva el formato vigente de la aplicación y `---` en períodos posteriores al corte. El estado documental `anteriorIngreso` es distinto de futuro y de dato pendiente; no se crean notas, cierres ni visados ficticios.

Dirección confirmó expresamente que confirmar una cursada de ingreso tardío también confirma que la información del colegio anterior consta en el legajo. El modal informa esta consecuencia antes de guardar. La leyenda automática es «(*) Primer bimestre, información perteneciente a colegio anterior, consta en legajo de alumno.», sustituyendo Primer por Segundo o Tercer según la página. Los PDFs de referencia permanecen fuera del repositorio; las pruebas utilizan exclusivamente datos sintéticos.

El gateway exige visados desde `bimestre_desde` hasta el corte inclusivo, únicamente con cursada CONFIRMADA. PENDIENTE conserva la exigencia histórica desde primero y SIN_CURSADA no habilita emisión. El adaptador rechaza cortes fuera del rango, históricos ausentes dentro del rango y datos anteriores al ingreso. La cursada ya forma parte de la huella de la instantánea; la versión de plantilla incorpora automáticamente los archivos modificados.

Los gateways docente e institucional devuelven `bimestreApoyos`. El editor compartido habilita los apoyos en ese bimestre; la entrega y el guardado conservan NO por defecto. El diagnóstico documental enlaza al bimestre correspondiente. Corregir apoyos conserva la política de retirada de visado e invalidación acumulativa. Promoción con acompañamiento continúa en cuarto. El render de cuarto sigue bloqueado por las fuentes anuales pendientes, una limitación previa independiente de las cursadas parciales.

Validación: pruebas de adaptador para ingresos en segundo, tercero y cuarto, faltantes reales y rangos inválidos; PocketBase temporal vacío con entrega sin primero, dependencias sólo del rango y defaults; interfaz institucional con corrección de apoyos en segundo, retirada y renovación de visado; generación y reutilización de PDFs de 13/14 páginas; render de alta tardía de 14 páginas revisado visualmente. Lint y build correctos. Los ensayos de navegador se ejecutan secuencialmente para evitar interferencia de caché y tiempos de arranque. Durante esos ensayos la base local habitual y producción permanecieron intactas; la publicación y regularización posteriores figuran en el hito productivo.

### Etapa 4: aceptación integrada y promoción

Validar: cursada normal 1–4; baja después de segundo antes y después de entrega; alta en segundo con primero fuera de alcance; falta de notas dentro del alcance; alta y baja en el mismo bimestre; cambio de alcance con datos existentes; dos directivos concurrentes; cambio durante render; PDF previo y ZIP; y cuarto con sus fuentes anuales pendientes. Ensayar con datos sintéticos en PocketBase aislado y ambos ciclos (13/14 páginas). Publicar por etapas mediante backend compatible, frontend y plantilla versionada según los procedimientos vigentes. La promoción se completó el 3 de octubre; el hito productivo registra el respaldo, las pruebas y la regularización aplicada.

## Reglas solicitadas

- El PDF representa el contenido visado en un momento determinado.
- Retirar el visado o corregir el contenido invalida el PDF y requiere una nueva generación tras el nuevo visado.
- Generación individual y masiva por grado y bimestre.
- Nombre de descarga: `APELLIDO, NOMBRE - BOLETIN X BIMESTRE.pdf`.

## Conservación recomendada

Guardar una instantánea documental y el archivo PDF emitido, junto con fecha, emisor, matrícula, curso, ciclo lectivo, bimestre de corte, versiones de plantilla/assets y hash. Descargar devuelve los mismos bytes, no vuelve a interpretar los datos actuales. El archivo se alojaría en almacenamiento protegido de PocketBase; su registro conserva referencia y metadatos, no un PDF codificado en una columna de texto. Referencia técnica: https://pocketbase.io/docs/files-handling/ . Verificar APIs concretas contra PocketBase 0.22.17 al implementar.

La regla actual del usuario sustituye la propuesta anterior de conservar PDFs históricos descargables: al invalidar, bloquear inmediatamente el acceso, cancelar operaciones pendientes y eliminar el archivo administrado. Conservar solamente trazabilidad de la emisión invalidada (identificador, fechas, motivo, hash, revisiones y versión), sin ofrecer descargarla ni reconstruirla desde una instantánea invalidada. Limpiar también esa instantánea según la política de conservación que se acuerde. Las copias ya descargadas por dirección no pueden retirarse de sus dispositivos; los backups tienen su ciclo de retención independiente.

La invalidación del registro debe ser transaccional con el retiro/corrección; la eliminación física debe ser reintentable fuera de la transacción. Un fallo de borrado no rehabilita el acceso. No prometer atomicidad entre SQLite y almacenamiento de archivos. Las descargas pasan por autorización y revalidación de vigencia; evitar URLs públicas o ZIP persistentes que permitan recuperar versiones retiradas.

## Vínculo con visado y dependencias

El backend actual expone revision_contenido y revision_visada. Una corrección incrementa la primera y retira el visado. Retirar y volver a visar sin editar puede conservar la misma revision_contenido: agregar una generación monotónica de autorización por alumno/período o identificador de evento de visado. El trabajo debe conservar y revalidar este identificador, no sólo el booleano VISADO ni la fecha.

La unidad documental es matrícula + ciclo lectivo + bimestre de corte. Sólo incluir datos académicos hasta el corte; posteriores permanecen futuros aunque ya tengan cargas. Propuesta: exigir visados vigentes de cada período académico incluido. Resolver explícitamente históricos previos a la app o altas tardías; jamás completar desde borradores docentes ni usar guiones para ocultar faltantes obligatorios.

Una emisión del segundo bimestre depende de primero y segundo. Retirar/corregir primero invalida todas las emisiones de ese alumno que lo incluyan, sin afectar archivos de compañeros. Invalidar un PDF acumulativo no significa retirar automáticamente todos los visados posteriores: la UI debe explicar qué dependencia requiere revisión.

La instantánea incluye datos personales, responsable elegido, apoyos, malla, escalas y datos anuales además de notas. Los cambios externos a la planilla también pueden cambiar lo impreso: vincular dependencias y revalidar una huella documental al finalizar y descargar. Si cambia el contenido documental aprobado, exigir revisión antes de regenerar. No usar la revisión global del curso como identidad única del PDF, ya que una corrección de otro alumno no debería invalidar todos los archivos.

## Generación

1. Servidor valida rol, alcance, visados y versiones esperadas; obtiene instantánea coherente en una transacción breve.
2. Registra solicitud con clave de idempotencia basada en alcance, visados, huella y versión de plantilla. Repetir una solicitud igual reutiliza el trabajo o archivo vigente.
3. Un worker privado renderiza React/HTML con Chromium fuera de la transacción. Usa plantilla y assets versionados, sin credenciales administrativas en el navegador ni datos leídos directamente por la plantilla.
4. Espera fuentes, imágenes y ajuste tipográfico. Rechaza desbordes pendientes, páginas adicionales o recursos faltantes; no publica PDFs parciales.
5. Revalida dependencias y autorización en transacción antes de publicar. Si cambió algo durante el render, descarta el resultado.
6. Guarda archivo protegido y hash; marca DISPONIBLE sólo tras completar y verificar almacenamiento. Limpia temporales o archivos huérfanos tras fallos.

Estados técnicos propuestos: EN_COLA, GENERANDO, DISPONIBLE, ERROR e INVALIDADO. No reemplazan CONTROL_DIRECTIVO, VISADO ni LISTO_PARA_PDF. El diseño/hardware del worker y su alojamiento requieren una prueba antes de decidir despliegue; no se incorpora un servidor al frontend estático por suposición.

## Individual y por grado

Confirmado por el usuario: emisión individual habilitada por el visado vigente y las dependencias del alumno, sin exigir que terminen sus compañeros. Lote completo habilitado con LISTO_PARA_PDF y dependencias completas; el servidor vuelve a comprobarlo. Un lote es una lista de operaciones individuales con concurrencia acotada, estado por alumno y reintentos sólo de fallidos o invalidados. Archivos vigentes se reutilizan.

Descarga masiva como ZIP: `GRADO - BOLETINES X BIMESTRE - AÑO.zip`, con PDFs individuales nombrados como pidió el usuario. Normalizar caracteres inválidos de sistemas de archivos y resolver homónimos con un sufijo estable sin DNI. Año y matrícula forman parte del identificador interno aunque no aparezcan en el nombre pedido. El ZIP se arma con un manifiesto de versiones vigentes y se revalida antes de entregarlo; no reutilizar un ZIP que contiene un archivo invalidado. Un fallo parcial se muestra como tal, con lista de faltantes y reintento, nunca como lote completo.

## Incorporación gradual

1. Cerrar reglas pendientes: elegibilidad individual/acumulada, responsable de portada, ausencias de históricos, captura anual y política de borrado. Usuario ya pidió eliminar el PDF invalidado; no volver a asumir archivo histórico descargable.
2. Mapear cada campo a su fuente y construir gateway/adaptador de instantánea sólo lectura. Probar con alumno local sintético por ciclo, sin botones de emisión aún.
3. Ensayar un PDF real desde la plantilla y validar paginación, fuentes, ajuste de consignas y observaciones extensas. Elegir alojamiento del worker con mediciones.
4. Implementar persistencia, invalidación y descarga protegida con migraciones/gateway; probar corrección y retiro antes, durante y después del render, incluido re-visado sin editar.
5. Añadir generación individual en revisión directiva: Generar PDF, estado/progreso, Descargar y Reintentar. Mantener la acción de visado independiente.
6. Añadir generación por grado en Bimestres: progreso, faltantes, reintentos y ZIP. Usar las mismas operaciones individuales.
7. Probar doble clic, dos directivos, desconexión, caída de worker, fallos de borrado, corrección de bimestres anteriores y cambios administrativos. Preparar promoción según documentos de entornos, hardening y despliegue.

Ninguna generación equivale a envío a familias. No se implementa correo, publicación familiar ni firma digital en este alcance.


## Vigencia acumulativa: definición para la siguiente implementación

El usuario confirmó la generación individual y busca una garantía del sistema sobre la actualidad del PDF respecto de todos los visados incluidos. Se recomienda implementar esta garantía; no depender de la memoria operativa de dirección. No representa firma digital ni certificación legal: el término de interfaz recomendado es «PDF vigente».

Cada emisión registra una lista explícita de dependencias por alumno y período: ID de visado, generación monotónica de visado y revisión de contenido aprobada. El snapshot del segundo bimestre guarda las dependencias de primero y segundo; tercero guarda primero, segundo y tercero. El cuarto guarda las cuatro. La cantidad es pequeña y acotada: no requiere reconstruir el PDF para comprobarla. Además se conserva la huella de otros datos documentales, según las reglas anteriores.

La descarga sólo se habilita si todos esos visados siguen vigentes, sus generaciones coinciden y las revisiones aprobadas coinciden con el contenido actual. Se comprueba en servidor al solicitar, al publicar el resultado y al autorizar una descarga. Realtime actualiza la interfaz, pero no es la garantía de vigencia. Retirar y volver a visar sin modificar notas genera una nueva autorización: una emisión invalidada nunca vuelve a ser válida por coincidencia de valores.

Para un alumno con PDFs emitidos hasta tercero: retirar el visado de segundo invalida las emisiones de segundo y tercero; primero permanece vigente. No se retiran automáticamente los visados de tercero ni se afectan compañeros. Corregir primero invalida todas las emisiones que lo incluyen. El servidor revoca su descarga en la misma transacción que retira/corrige el visado; cancela trabajos pendientes y programa borrado físico reintentable.

Al volver a visar el período corregido, las emisiones afectadas quedan pendientes de regeneración cuando todas sus dependencias vuelven a cumplir las condiciones. Para v1, la regeneración será una acción explícita individual o de lote, no un proceso automático silencioso. El ZIP se arma sólo con versiones vigentes y revalida su manifiesto antes de entregarse.

La garantía corresponde al instante de autorización de descarga. Un cambio concurrente posterior no permite retirar bytes ya entregados. La app informa cuál archivo sigue vigente; no puede certificar permanentemente una copia guardada fuera del sistema. Un QR/verificador público o una firma digital no están incluidos en esta fase.

Pendiente antes de implementar: distinguir período futuro, período anterior obligatorio con visado faltante y período previo no aplicable a la cursada por alta tardía o historia fuera de la app. «Si los hubiese» no debe implementarse como saltar silenciosamente registros ausentes. El servidor determina el conjunto esperado y bloquea los faltantes obligatorios con un motivo comprensible.

Pruebas de aceptación específicas: retirar segundo invalida sólo segundo y posteriores del mismo alumno; re-visado sin editar no resucita PDFs; corrección durante render impide publicación; URL previa y ZIP previo no permiten nuevas descargas inválidas; error de borrado mantiene revocado el acceso; un visado faltante en período requerido bloquea la generación y señala el período.


## Primera entrega local: preparación y elegibilidad

28 de septiembre de 2026: inspección inicial de desarrollo completada. PocketBase local responde health 200; dispone de los cuatro períodos y cinco registros de visado (uno VISADO y cuatro PENDIENTE_REVISION). El esquema local de visados coincide con el snapshot versionado y aún no tiene generación monotónica de autorización ni colecciones de emisión. No se modificaron datos, reglas, esquema o producción en esta inspección.

Orden para comenzar:

1. Respaldar el entorno local y ensayar cambios sobre una copia de desarrollo aislada. Preservar los datos de prueba existentes.
2. Añadir por migración la generación monotónica de autorización del visado y actualizarla en los gateways de visado, retiro y corrección. Inicializar coherentemente registros existentes y comprobar que retirar/revisar sin editar cambia la identidad de autorización.
3. Crear una consulta institucional de elegibilidad por alumno, ciclo y bimestre. Responder períodos requeridos, estado de sus visados y motivos de bloqueo; no generar ni almacenar archivos en este paso. Para casos normales exigir períodos 1..corte. Ante historia/alta tardía ambigua, devolver un motivo explícito pendiente de política, sin omitir períodos automáticamente.
4. Probar casos de primero habilitado, segundo bloqueado por primero, segundo habilitado por ambos, corrección de primero y nuevo visado sin editar. Usar datos sintéticos aislados y validar acceso autenticado.
5. Incorporar esta información a revisión directiva sin ofrecer todavía un botón de generación que no funcione.

Después: consulta de instantánea documental, prueba de motor, colecciones de emisión/dependencias y archivos protegidos, generación individual, lotes. No es necesario crear ahora todo el esquema definitivo de archivos para comprobar las reglas de elegibilidad. El alcance de esta primera entrega permite probar integridad antes de introducir Chromium, almacenamiento y descargas.


## Primera entrega implementada y verificada localmente

Migración `1790553600_versioned_approval_authorization.js` aplicada a desarrollo. Respaldo previo consistente, con PocketBase detenido, en `C:/pocketbase/backups/pdf-eligibility-20260928/data.db`; preserva la base anterior y no modifica archivos de almacenamiento. Ensayo en copia aislada `C:/pocketbase/pdf-eligibility-test`, puerto 8092. La instancia habitual 8090 conserva los cinco visados originales y su contenido; únicamente se inicializó la nueva generación.

Implementación: contador de autorización en visado/retiro/corrección y cálculo de elegibilidad incorporado a la lectura transaccional existente de revisión. No se agregó un endpoint redundante. Interfaz con resultado por alumno, sin botón de emisión; los eventos de otros períodos del mismo curso también provocan actualización y ocultan el resultado anterior mientras está desactualizado. Esquema snapshot actualizado desde la colección local. Listas de despliegue incluyen la nueva migración, sin ejecutar despliegue.

Pruebas HTTP en copia aislada: primero elegible; segundo elegible con ambas autorizaciones; retiro de primero bloquea segundo sin retirar su visado; versión obsoleta devuelve 409; nuevo visado sin editar incrementa generación sin incrementar contenido; repetir visado no incrementa; corrección incrementa ambas revisiones y bloquea la dependencia; revisión sin sesión devuelve 401. Los cambios de prueba no se trasladaron a la instancia habitual.

Pruebas reproducibles de reglas: `node --test deploy/test-pdf-eligibility.cjs` (cinco casos, incluyendo corte, dependencia, generación, faltantes, duplicados y ciclo incorrecto). Verificación del entorno habitual con `deploy/verify-pocketbase-dev.ps1`: todos los controles correctos. No se generó ni invalidó un PDF real: almacenamiento y motor siguen pendientes.

Próximo paso: mapa campo/fuente, decisiones de responsable e históricos y gateway de instantánea documental. Después prueba real de renderizado y persistencia de emisiones. La validación visual completa del nuevo mensaje en la pantalla operativa sigue pendiente de revisión conjunta.


## Lectura de instantánea implementada

El usuario confirma que cada alumno tiene un único tutor vinculado por norma del colegio. La lectura requiere exactamente un responsable distinto; cero o varios bloquean con un motivo explícito, sin selector ni prioridad arbitraria. Esta validación no modifica el modelo de vínculos existente ni borra duplicados.

Se implementó en desarrollo el GET de instantánea documentado en `pocketbase-api.md`, reutilizando la lectura académica y dentro de una sola transacción. No se conecta todavía la plantilla a una respuesta incompleta ni se ofrece Generar PDF. Mapa de fuentes:

| Bloque | Fuente | Tratamiento |
| --- | --- | --- |
| Alumno y tutor | alumnos, alumno_responable, responsables | Identidad mínima, un tutor único |
| Año y curso | ciclos_lectivos, cursos, inscripción | Alcance validado; grado numérico a resolver en adaptador |
| Materias y consignas | curso_materias del año, materias, criterios_evaluacion | Orden curricular y cinco criterios existentes, sin fixtures |
| Notas y PPI | evaluaciones_materia, evaluaciones_criterios | Sólo períodos incluidos, referencias explícitas a escala |
| Escala | valores_escala del curso | Etiqueta y peso sin equiparar peso a nota impresa |
| Asistencia y observaciones | cierres_periodo_alumno | Números explícitos, conserva cero; ausencia no equivale a cero |
| Apoyos | inscripciones | Valores actuales, promoción con acompañamiento reservada a cuarto |
| Contacto y fechas | alumnos e inscripciones | Datos actuales; no representan historial de cambios |
| Síntesis/promoción/historial | Sin fuente confirmada | Pendientes explícitos; no inferidos |

Pruebas HTTP locales de sólo lectura: un alumno con visado obtiene 200, 10 materias y un período; dos lecturas conservan huella; cuatro alumnos pendientes obtienen 422; anónimo obtiene 401. Se verificó exclusión de credenciales y separación de los períodos posteriores. No se modificaron calificaciones ni vínculos. La huella describe la lectura actual, no garantiza vigencia después de un cambio ni reemplaza la revalidación que deberá hacer el emisor.

Siguiente paso: adaptador de escala y contrato documental, con tratamiento explícito de ausencias y bloques anuales. Después vista previa institucional sobre esta instantánea y prueba del motor. La política de campos anuales y de históricos no aplicables sigue pendiente.

## Adaptador documental de primer ciclo

Se agregó el contrato TypeScript de la instantánea, su servicio de lectura y `adaptarInstantaneaDocumental`, separado de los componentes visuales. Transforma las referencias de la escala existente en conceptos de presentación, conserva ceros y observaciones vacías y deja los bimestres posteriores como futuros. Los pesos de escala representan orden: nunca se convierten en notas numéricas impresas. Datos académicos obligatorios ausentes, duplicados o fuera del corte bloquean la adaptación.

El usuario confirmó que aún no está cargado el catálogo de segundo ciclo. Los grados 4 a 7 quedan bloqueados explícitamente en este adaptador hasta incorporar y validar concepto y número. No se modificó la base ni se creó una equivalencia artificial. Las muestras de diseño de los siete grados siguen disponibles como muestras, separadas de esta lectura operativa.

Síntesis, promoción y registro administrativo permanecen futuros antes del cuarto bimestre y sin dato al llegar al cuarto, con un pendiente explícito de integración. No se deduce historial a partir de contactos actuales. Obtener un documento adaptable permite preparar la vista previa; no declara habilitada la emisión.

Validación: ocho pruebas automatizadas entre `deploy/test-document-adapter.cjs` y `deploy/test-pdf-eligibility.cjs`, lint y build correctos, con el warning conocido de tamaño del bundle. Una lectura autenticada del alumno visado de desarrollo se adaptó sin bloqueos a dos materias formativas y ocho académicas. La comprobación fue de sólo lectura y no guardó datos personales en el repositorio.

Próximo paso: conectar la vista previa institucional individual con esta instantánea, mostrar pendientes y bloqueos, y verificar el renderizado antes de incorporar motor y almacenamiento. El adaptador y servicio todavía no están conectados a la interfaz operativa. No hay PDFs emitidos ni cambios en producción.

## Vista previa institucional individual

La revisión directiva incluye «Vista previa del boletín» para el alumno seleccionado cuando los visados acumulados están completos, la revisión está actualizada y no hay cambios pendientes. Cada apertura consulta nuevamente el gateway y adapta su respuesta; no usa las muestras del diseño. El modal reutiliza la plantilla centralizada y permite navegar sus 13 páginas de primer ciclo. La carga del módulo visual es diferida.

El servidor vuelve a validar las condiciones al leer. Los errores se muestran sin documento y permiten reintentar; los bloqueos del adaptador (incluida la escala de segundo ciclo ausente) se explican en el modal. Los campos anuales pendientes se muestran como aviso. Cambiar alumno, período, revisión local o recibir una nueva versión del workflow del curso desmonta la vista previa. Las respuestas tardías de solicitudes desmontadas se descartan. Realtime no reemplaza la revalidación de una futura emisión.

La vista es de revisión: no guarda instantáneas, no ofrece descarga ni declara emitido el PDF. No se persisten datos documentales en almacenamiento del navegador. Los datos institucionales se centralizaron para compartirlos con la muestra de diseño.

Verificación en Edge con sesión de desarrollo: apertura desde un alumno visado, 13 páginas, cero consignas con desborde y cero errores JavaScript; respuesta 422 simulada sin páginas residuales y reintento exitoso contra el gateway local. Se revisó la portada y se aisló su tipografía de los títulos globales de la app. Lint, build y ocho pruebas automáticas correctos; continúa el warning conocido de bundle. No se modificaron notas ni producción.

Para revisar: Bimestres → curso entregado → alumno visado → Vista previa del boletín. Próxima etapa: prueba de generación PDF real y definición de persistencia y vigencia, conservando los pendientes anuales y de escala de segundo ciclo.

## Prueba local del motor PDF y ajustes de revisión

Por indicación del usuario, el aviso de campos anuales se omite en los bimestres 1 a 3. Esos campos siguen futuros y no son faltantes de la carga directiva. En cuarto se conserva el pendiente hasta implementar su fuente. No se ajusta la celda de calificación general para «No corresponde a la planificación del bimestre»: esa opción no forma parte de la calificación general operativa; su presencia en mocks no justifica cambiar el diseño.

Se agregó `deploy/probe-document-pdf.cjs`, una prueba local de impresión Chromium/Edge. Reutiliza el HTML y CSS de la plantilla ya renderizada, espera fuentes e imágenes y rechaza consignas marcadas con desborde. Imprime en una página aislada del mismo origen, sin interfaz ni scripts de la aplicación. Se corrigió la sustitución silenciosa de fuentes causada por imprimir desde un origen vacío. No es un worker productivo ni autoriza emisiones; no persiste archivos en PocketBase ni declara vigencia.

Uso: definir `PLAYWRIGHT_MODULE` con la ubicación de Playwright disponible en el equipo y ejecutar `node deploy/probe-document-pdf.cjs "http://127.0.0.1:5173/plantilla-boletin.html?grado=1" "C:/pocketbase/pdf-probe/primer-ciclo.pdf"`. Requiere Vite local y Microsoft Edge. No agrega dependencias de producción ni contiene credenciales. Para una instantánea autenticada, el helper exportado recibe la página ya abierta en un contexto de navegador independiente.

Resultados finales con muestras ficticias de grados 1 y 7: 13 y 14 páginas A4, aproximadamente 670 y 680 kB; impresión de unos 0,95 segundos por archivo después de cargar recursos (no es tiempo total ni medición del VPS). Se rasterizaron todas las páginas con Poppler y se revisó su distribución. Los archivos de prueba permanecen fuera del repositorio, en `C:/pocketbase/pdf-probe`. La primera prueba con lectura operativa se realizó antes del ajuste de fuentes; al repetir ya no había un alumno VISADO local, por lo que la validación final del motor utilizó muestras y no modificó visados para habilitarla.

Lint, build y las ocho pruebas existentes pasan. La prueba verifica paginación y carga de recursos; aún falta un control completo de desbordes por bloque y la validación final en el futuro worker. Próximo paso: definir y construir la persistencia de emisiones y su invalidación transaccional, antes de habilitar Generar/Descargar en la interfaz. Segundo ciclo real sigue bloqueado por catálogo pendiente.

## Generación individual de prueba desde la interfaz

Se agregó «Generar PDF de prueba» al pie de la vista previa únicamente en desarrollo. Permite revisar el archivo real sin declarar una emisión persistida. El botón requiere adaptación válida y ausencia de pendientes; bloquea segundo ciclo sin catálogo y cuarto bimestre sin fuentes anuales. Una solicitud descarga `APELLIDO, NOMBRE - BOLETIN X BIMESTRE.pdf`. Cerrar o cambiar el alcance aborta la descarga pendiente del cliente.

`localPdfPlugin` atiende POST `/__cys/pdf-prueba` sólo en el servidor Vite de desarrollo, desde loopback y con origen local permitido. Recibe matrícula, período y huella, nunca HTML aportado por el cliente. Reenvía la sesión institucional exclusivamente al gateway local de instantánea; valida elegibilidad y huella antes del render y vuelve a consultarlas antes de entregar los bytes. El navegador de impresión recibe sólo la instantánea interceptada en memoria, sin credenciales. Los requests externos del navegador están bloqueados.

`boletin-render.html` reutiliza el adaptador y los componentes documentales, espera fuentes e imágenes y el ajuste de consignas. Playwright/Edge imprime; pdf-lib valida 13 páginas A4 antes de la segunda lectura. Ambas dependencias son de desarrollo. El módulo de impresión y el botón no se publican como funcionalidad productiva. El servicio limita a un trabajo simultáneo, responde no-store y no escribe PDF ni instantánea en disco o PocketBase. Una descarga ya entregada no se puede retirar del equipo del directivo.

Verificación: descarga real desde un alumno visado local, 13 páginas A4 y revisión rasterizada de una página académica. Nueve pruebas pasan, incluida la integración sintética `node --test deploy/test-local-pdf.cjs`: 401 sin sesión, 403 por origen ajeno, 409 por huella anterior, 422 por visado faltante, PDF válido con dos lecturas, 409 al cambiar la huella durante render y 422 para segundo ciclo. La prueba requiere Edge instalado; no modifica la base habitual. Lint y build correctos, con warning de bundle conocido.

Para probar: iniciar PocketBase local y `npm run dev`, abrir Bimestres → alumno elegible → Vista previa → Generar PDF de prueba. El archivo queda en las descargas elegidas por el navegador. No es el almacenamiento acordado ni una emisión certificada como vigente: siguen pendientes las colecciones de emisión/dependencias, worker desplegable, invalidación transaccional, borrado y descarga protegida. Esta entrega hace revisable el PDF desde la interfaz antes de implementar esa etapa.

## Apoyos anuales vinculados a inscripción

Aclaración confirmada: promoción con acompañamiento, posee apoyos y cuáles ya pertenecen a `inscripciones`; la UX los presenta dentro del boletín. El gateway documental los lee desde esa inscripción. Posee apoyos y su detalle se completan en primer bimestre y se conservan para los cortes siguientes. Promoción con acompañamiento se muestra sólo en cuarto, aunque el valor ya exista al pedir un corte anterior. Esto es independiente de síntesis/promoción de la hoja anual, cuyas fuentes siguen pendientes.

El adaptador imprime SI como SÍ, NO como NO y «Cuáles» como `---` cuando no hay apoyos. Con SI muestra el detalle persistido; con valor ausente o `-` conserva el estado sin dato y no inventa NO ni utiliza detalles residuales. La revisión de sólo lectura local encontró tanto una inscripción visada con NO como otra con `-`: ese último caso explica que aparezca Pendiente aun estando implementada la relación. No se modificaron inscripciones ni visados. Pruebas cubren los cuatro cortes, detalle no aplicable, ausencias y detalle residual.

## Emisiones persistidas y descarga vigente en desarrollo

La generación individual local ahora publica el archivo en `emisiones_boletin` mediante el gateway. Conserva PDF protegido, instantánea, dependencias de todos los visados incluidos, huella documental, huella SHA-256 del archivo, versión de plantilla/assets, usuario emisor, nombre de descarga y fechas del registro. Todas las reglas de acceso directo a la colección están cerradas. El archivo tampoco puede descargarse por la URL estándar sin autorización; se utiliza el gateway de descarga que vuelve a comprobar la instantánea actual.

Publicar exige simultáneamente sesión institucional y clave privada del generador. La clave local está en `C:/pocketbase/pdf-worker-dev.key` y en la variable no pública `CYS_PDF_WORKER_KEY` de `.env.development.local`; el lanzador de PocketBase carga el archivo. No llega al navegador, no se registra ni se versiona. Se requiere configurar un secreto separado antes de una futura promoción; el VPS no fue modificado.

La publicación revalida huella y visados dentro de una transacción. Repetir una publicación del mismo alumno, período, huella y versión reutiliza la emisión disponible. La interfaz consulta primero si ya existe: la segunda descarga obtiene los mismos bytes sin ejecutar Chromium. Cambios de plantilla/assets requieren nueva emisión. No se usa el HTML proporcionado por el cliente para publicar.

Retirar o modificar un visado invalida en la misma transacción las emisiones del mismo alumno con corte igual o posterior. Se borra inmediatamente su instantánea; permanecen metadatos/dependencias de auditoría. El archivo queda inaccesible desde ese momento. Cada minuto una tarea intenta quitar físicamente los archivos invalidados; si falla conserva la referencia para reintentar. Cambios externos a la planilla se detectan por la huella al consultar o descargar y también invalidan el documento. Una emisión INVALIDADA nunca se descarga ni se reactiva al volver a visar.

Migración `1790625600_document_emissions.js` probada en copia aislada 8092 y aplicada a desarrollo 8090. Respaldo previo consistente con PocketBase detenido: `C:/pocketbase/backups/pdf-emissions-20260928/data.db`. La colección nueva se incorporó al snapshot de esquema y los artefactos a las listas de promoción, sin ejecutar despliegue. No se alteraron notas ni visados de la instancia habitual.

Verificación HTTP aislada: publicación 200, repetición devuelve el mismo ID, descarga autenticada 200, URL anónima del archivo 403, retiro de visado 200, descarga anterior 409, instantánea eliminada y limpieza física posterior registrada con archivo vacío. Prueba de interfaz habitual: generar/descargar y volver a descargar devolvieron bytes idénticos. Doce pruebas automatizadas, lint y build correctos; persiste el warning conocido del bundle.

La acción local pasa a «Generar / descargar PDF» y luego «Descargar PDF». Informa cuando el PDF quedó guardado. Si cambia el boletín, se debe cerrar y reabrir la vista previa. Esta es la primera persistencia funcional individual; aún no hay cola durable de renders, estados de progreso persistidos, lotes/ZIP ni worker desplegado. El motor sigue dentro del servidor local Vite y el botón se habilita sólo en desarrollo. Un fallo durante render no crea una emisión disponible. Resta ensayar fallos de almacenamiento y recuperación de huérfanos antes de producción; no se promete atomicidad entre archivos y SQLite. Segundo ciclo y cuarto bimestre mantienen los bloqueos documentales ya descritos.


## Lotes por curso y descarga ZIP en desarrollo

Desde Bimestres → revisión del curso → «Generar PDFs / ZIP del curso», dirección puede preparar el conjunto de boletines incorporados a la revisión del período seleccionado. No exige que todo el grado esté visado: cada alumno se comprueba individualmente y los excluidos aparecen con su motivo. Las altas sin incorporar se informan aparte. El lote no modifica notas, matrícula ni visados.

1. Abrir el modal y seleccionar «Preparar PDFs del curso». Se consulta nuevamente la revisión autoritativa.
2. Procesar secuencialmente los boletines con visados acumulativos completos. Cada uno consulta su instantánea y usa el mismo generador individual, incluyendo adaptación, control de cambios, almacenamiento y reutilización de emisiones existentes.
3. Revisar el resultado por alumno. Una falla individual queda visible y no descarta los demás PDFs guardados. El contador del botón informa exactamente cuántos archivos integrarán el ZIP.
4. Seleccionar «Descargar ZIP». El servidor consulta otra vez instantánea, pertenencia al curso, huella, versión de plantilla e identidad de cada emisión; obtiene sus bytes mediante la descarga protegida. Después de reunir los archivos vuelve a validar todas las entradas. Si alguna cambió, rechaza el ZIP completo y pide preparar nuevamente el lote.
5. «Volver a preparar» relee los datos y reutiliza los PDFs que sigan vigentes. Cerrar el modal cancela las solicitudes del cliente y detiene los siguientes alumnos; una emisión que ya estuviera procesándose en el servidor puede terminar guardándose. Los PDFs guardados no se pierden. El proceso no continúa como una tarea durable después de cerrar la ventana.

Cada PDF conserva el nombre `APELLIDO, NOMBRE - BOLETIN X BIMESTRE.pdf`. Ante nombres coincidentes, incluyendo diferencias sólo de mayúsculas, se agrega `(2)`, `(3)`, etc. para evitar sobrescrituras al extraer en Windows. El ZIP se identifica por curso, bimestre y año. No se incluyen informes de errores dentro de los archivos destinados a las familias; las exclusiones permanecen en el modal.

El ZIP se arma en memoria y no se persiste en PocketBase ni en disco del servidor. Las emisiones individuales son la fuente persistida. La validación final es por archivo, no una transacción conjunta de todos los alumnos; acredita las verificaciones realizadas durante la descarga, no una vigencia indefinida del ZIP. Ningún archivo descargado previamente puede revocarse en el equipo del usuario.

Límites locales: hasta 100 boletines y 100 MB por ZIP, un trabajo de generación o empaquetado activo por servidor. `fflate` se agrega exclusivamente como dependencia de desarrollo para escribir el archivo ZIP; no incorpora una dependencia de ejecución al frontend productivo. El endpoint exige la configuración del almacenamiento de emisiones y nunca incluye PDFs de prueba no persistidos.

Verificación: 13 pruebas automatizadas con `node --test deploy/test-document-adapter.cjs deploy/test-pdf-eligibility.cjs deploy/test-pdf-emissions.cjs deploy/test-local-pdf.cjs deploy/test-pdf-batch.cjs`. El caso nuevo verifica autenticación, origen, lote vacío/duplicado/malformado, pertenencia al curso, identidad de emisión, nombres coincidentes, bytes íntegros y cambio detectado después de descargar los archivos pero antes de entregar el ZIP. La prueba de interfaz local obtuvo dos PDFs A4 de 13 páginas y tres exclusiones por falta de visado, sin errores JavaScript, y verificó el cierre durante la preparación. Los archivos de comprobación permanecen fuera del repositorio. Lint y build correctos; persiste el warning conocido del bundle.

No requiere nuevas colecciones, migraciones ni modificaciones de hooks. El motor y el acceso a lotes siguen disponibles sólo en desarrollo. Continúan pendientes la integración y validación de la escala real de segundo ciclo, las fuentes de las últimas hojas anuales y el despliegue del generador productivo. Cargar el catálogo de segundo ciclo no elimina automáticamente el bloqueo explícito actual del adaptador: debe validarse su contrato antes de habilitarlo.


## Escala operativa de segundo ciclo

Se verificó el catálogo local cargado por el usuario: No alcanzó los objetivos 1, 2 y 3; En proceso 4 y 5; Alcanzado 6 y 7; Avanzado 8 y 9; Destacado 10. El adaptador extrae el número explícito de la etiqueta y conserva el concepto como dato separado. El peso numérico no interviene en la nota impresa. Se normalizan acentos, mayúsculas y espacios. Los valores desconocidos, duplicados por ID, sin número o con números fuera de 1–10 bloquean el documento. Primer ciclo sigue imprimiendo únicamente conceptos.

«No corresponde» continúa soportado sin número y se expande al texto institucional en la plantilla, pero todavía no estaba presente en el catálogo de segundo ciclo al revisar la base. No se agregó un registro automáticamente. La malla de segundo ciclo exige 11 materias, dos formativas y nueve académicas; el motor verifica 14 páginas A4. La plantilla existente muestra concepto y número en líneas separadas, incluyendo sus formatos para textos largos.

Por autorización expresa del usuario se actualizaron únicamente los vínculos `cursos.escala_id` de 4.º–7.º en PocketBase local, mediante administración. La cuenta institucional no admite esta edición directa. Se verificaron los cuatro vínculos guardados. No se convirtieron notas anteriores ni se tocaron visados: el usuario recargará las notas de prueba. Las referencias a valores de la escala anterior no se resuelven en la escala nueva y bloquean la emisión hasta corregirlas mediante la planilla.

Validación automatizada: 15 pruebas; todas las etiquetas para los cuatro grados, independencia del peso numérico, No corresponde sin número, rechazo de números inválidos, regresión de primer ciclo y generación real con Edge de 14 páginas desde una instantánea sintética de segundo ciclo. Lotes/ZIP conservan los controles existentes. Lint y build correctos. Resta la comprobación operativa con un alumno de segundo ciclo después de recargar notas y visar; no se fabricaron calificaciones ni autorizaciones para completar esa prueba. El cuarto bimestre sigue bloqueado para emisión por fuentes anuales pendientes; el generador productivo aún no está desplegado.


## Publicacion productiva de boletines PDF — 29 de septiembre de 2026

PocketBase productivo recibio las migraciones `1790553600_versioned_approval_authorization.js`, `1790625600_document_emissions.js` y `1790630000_second_cycle_grading_catalog.js`, junto con los hooks documentales. Respaldo consistente anterior: `/root/pb/deploy_backups/20260928-223816`. El publicador ahora conserva tambien todo `pb_migrations` y storage para recuperacion. Se ensayaron las migraciones sobre una copia remota aislada y saneada; no se trasladaron alumnos, notas ni bases de desarrollo al VPS. La migracion de catalogo crea los diez valores de segundo ciclo ausentes sin duplicar los existentes y vincula los cursos 4 a 7; no convierte calificaciones ya cargadas. Tambien se aplico en desarrollo, con respaldo `C:/pocketbase/backups/second-cycle-catalog-20260929/data.db`. No cambia el esquema de colecciones.

El motor ya no depende de un servidor Vite productivo. `scripts/build-pdf-worker.mjs` genera `dist-render` con la plantilla y assets estaticos. `scripts/pdf-worker.ts` sirve esos archivos exclusivamente por loopback y reutiliza `createPdfMiddleware`, compartido con desarrollo. `cys-pdf.service` ejecuta Node como usuario sin privilegios `cys-pdf` en 127.0.0.1:8093; Chromium conserva su sandbox. Node 24.21.0 fue instalado desde nodejs.org con comprobacion SHA-256 y Chromium desde Playwright. El servicio limita memoria a 900 MB y mantiene un solo trabajo activo; no incorpora una cola durable.

Caddy publica unicamente POST/OPTIONS `/api/cys/pdf/generar` y `/api/cys/pdf/lote` hacia el worker, conservando PocketBase para las demas rutas. El middleware restringe origen a `https://www.creceryser.edu.ar`, `https://creceryser.edu.ar` y `https://crecer-y-ser-ten.vercel.app`, valida la sesion con los gateways de PocketBase, no confia en HTML del cliente y no pasa credenciales al navegador de impresion. La clave privada vive solo en `/etc/cys-pdf.env`, permisos 0600, y la cargan ambos servicios; es independiente de la clave local. Los archivos de impresion internos y health del worker no se exponen por Caddy. El frontend productivo deriva la URL del servicio desde `VITE_POCKETBASE_URL`; desarrollo conserva los endpoints Vite locales.

Operacion reproducible: `deploy/publish-pocketbase.ps1` actualiza esquema/hooks, y `deploy/publish-pdf-worker.ps1` construye, empaqueta, instala una release, ejecuta impresion y ZIP sinteticos bajo el usuario del servicio y valida/re carga Caddy. Las releases viven en `/opt/cys-pdf/releases`, con symlink `/opt/cys-pdf/current`; el staging conserva el destino anterior y la configuracion anterior de Caddy. Para rollback del worker, restaurar ese symlink, reiniciar `cys-pdf` y restaurar el proxy si cambio; para PocketBase, usar el respaldo compatible y no revertir el catalogo borrando notas referenciadas. No publicar solo el frontend si el servicio PDF no supera sus pruebas.

Verificaciones: health PocketBase local/productivo, migraciones registradas, permisos de endpoints sin sesion, preflight CORS 204, generacion con Chromium/Linux de 13 y 14 paginas, y prueba del middleware productivo con backend sintetico que obtiene un PDF de 14 paginas y comprueba bytes identicos dentro del ZIP. Las pruebas de persistencia/invalidation contra PocketBase habian sido verificadas en una copia aislada local. No se generaron notas ni visados ficticios en produccion. Queda la aceptacion con una sesion institucional y los datos operativos del colegio, ademas de las fuentes de cierre anual pendientes. Lint, build y las 15 pruebas automatizadas pasan; sigue el warning conocido de bundle.


## Pulido del flujo de descarga — 30 de septiembre de 2026

La revisión individual elimina la vista previa institucional y su modal, navegación de páginas y estilos. La barra del alumno muestra VISADO o SIN VISAR, Visar / Quitar visado y Descargar PDF. El mismo botón cambia entre Visar y Quitar visado según el estado del alumno. Quitar visado requiere confirmación e invalida los PDFs que incluyan ese bimestre; las correcciones siguen invalidándolo automáticamente. Descargar PDF exige la elegibilidad acumulativa vigente, sin cambios locales pendientes ni actualizaciones en curso. Consulta una instantánea nueva y llama al generador existente, que reutiliza la emisión disponible o genera y guarda una nueva; el servidor conserva sus comprobaciones documentales y de vigencia. Cambiar alumno, curso, período o revisión cancela la solicitud del cliente, al igual que perder la habilitación. Una emisión que ya esté procesándose puede terminar guardándose en el servidor. Las plantillas técnicas de desarrollo y el render interno del motor siguen siendo necesarios.

El modal masivo omite el aviso introductorio de reglas y conserva resultados, exclusiones, errores y progreso. En el PDF, las observaciones confirmadas vacías o compuestas sólo por espacios se imprimen como --- centrado horizontal y verticalmente. El dato persistido permanece vacío; los períodos futuros y datos faltantes conservan su tratamiento documental. Este cambio de plantilla modifica su versión calculada y permite regenerar las emisiones anteriores.


### Recuperación de autorización local del generador

El 30 de septiembre se reprodujo un 403 al publicar: PocketBase respondía «Generador no autorizado» aunque la clave de `.env.development.local` coincidía con `C:/pocketbase/pdf-worker-dev.key`. Reiniciar la instancia local mediante `deploy/start-pocketbase-dev.ps1` restableció la autorización. Se comprobó una descarga operativa 200 con emisión persistida y 13 páginas A4, sin modificar notas ni visados. El middleware ahora distingue el rechazo 403 del publicador y pide revisar la clave privada y reiniciar los servicios; los mensajes de cambio documental indican actualizar y volver a descargar, sin referencias residuales al modal eliminado.


## Resultado explícito de generación y UX de descarga

El publicador devuelve `{ id, created }`: created es true sólo si almacenó una emisión nueva dentro de esa transacción; false si reutilizó una emisión coincidente. El worker entrega `X-CYS-PDF-Result: generated | reused | unknown` y lo expone por CORS. Una descarga de una emisión ya encontrada usa reused; tras render y publicación utiliza created para distinguir una nueva emisión de una reutilización concurrente. Si un backend anterior no informa created, devuelve unknown sin atribuir una generación. No cambia permisos, persistencia ni vigencia. La primera generación y la regeneración tras cambios se presentan juntas como «Generado ahora».

El modal usa Obtener PDFs del curso y Actualizar PDFs del curso. Sus estados son Por comprobar, Procesando PDF…, PDF disponible y No disponible. Detalle muestra Ya estaba generado o Generado ahora según el resultado del servidor; los bloqueos muestran su motivo. Al terminar informa cuántos PDFs están disponibles, existentes y generados ahora. Ante versiones anteriores sin metadatos, informa sólo la disponibilidad. Descargar ZIP mantiene su contador y muestra Descargando ZIP… durante el empaquetado y validación, sin señalar actividad de generación. La descarga individual muestra Procesando PDF… y confirma Descarga iniciada · PDF existente o PDF generado ahora, sin afirmar que el navegador haya terminado de guardar el archivo.


## Bloqueos de visado y fallos de servicio en lotes — 1 de octubre de 2026

La falta de visado es una exclusión esperada, no un fallo del proceso: el alumno permanece No disponible con el motivo de elegibilidad y no fuerza una barra roja. Los rechazos documentales 422 recibidos al consultar la instantánea o solicitar el PDF se tratan igual, incluyendo un visado retirado entre consultas. Los errores del servicio se cuentan por separado, permiten reintentar con Actualizar PDFs del curso y no se confunden con alumnos sin visar. El rechazo de autorización privada del publicador conserva el 403, pero muestra un mensaje funcional de indisponibilidad sin instrucciones sobre claves, PocketBase o reinicios en la interfaz.

El diagnóstico local encontró al alumno 15 ya visado y elegible y reprodujo el rechazo de la clave del worker. Reiniciar PocketBase con el lanzador versionado recuperó la autorización; la generación de ese alumno devolvió 200, generated y una emisión almacenada, sin modificar notas ni visados. Un cambio de visado invalida emisiones, pero no cambia la clave privada del proceso. Si se inicia PocketBase fuera del lanzador con un entorno incompleto, los PDFs existentes pueden seguir descargándose mientras las nuevas publicaciones se rechazan.


## Inicio automático del lote — 1 de octubre de 2026

Generar PDFs del curso abre el modal e inicia la obtención sin un segundo clic. La consulta inicial muestra Consultando boletines… y cancela su solicitud al cerrar. El arranque se programa para el siguiente turno del navegador y se cancela al desmontar, evitando duplicar consultas y renders durante la comprobación adicional de efectos de StrictMode. Cada apertura nueva relee el curso y reutiliza sus PDFs vigentes. La acción manual restante es Actualizar PDFs del curso.

Descargar PDFs (N) inicia la descarga manual del ZIP; el formato, validaciones y límite del archivo permanecen iguales. Abrir no inicia una descarga al equipo. Cerrar detiene los siguientes alumnos y aborta las solicitudes del cliente; un render ya iniciado puede terminar en el servidor. Reabrir durante ese intervalo puede recibir 429: la interfaz informa que el servicio está terminando otro PDF y permite actualizar después, sin reintentos automáticos. El componente se identifica por curso y período para aislar aperturas de distintos alcances.

Prueba de interfaz con datos sintéticos y Edge: ejecución única bajo StrictMode, consulta inicial, cierre durante lectura y aborto, reapertura con servicio ocupado, curso vacío y fallo de consulta. No modifica PocketBase ni datos académicos.


## Abstracción de generación en la interfaz — 1 de octubre de 2026

Dirección ve PDF listo o Falta visar en los casos habituales. Se elimina la columna Detalle y los conteos de generación/reutilización. El resumen muestra únicamente PDFs listos para descargar; el origen técnico del archivo sigue disponible en el contrato del servicio y las pruebas, pero no interviene en la presentación. Un bloqueo documental distinto del visado usa Revisar datos; un fallo del servicio usa Reintentar. Los motivos pueden consultarse sobre la etiqueta de estado y las alertas siguen separando visados pendientes de fallos reales.

Al quitar un visado se invalidan sus emisiones. Volver a visar no resucita el archivo anterior: la próxima apertura automática del modal, actualización o descarga individual genera y almacena el PDF nuevo cuando corresponde, sin una acción de regeneración explícita para dirección. No se agrega una cola en segundo plano ni una generación al confirmar el visado: el procesamiento continúa ocurriendo durante la obtención/descarga, con revalidación de datos y autorizaciones. La interfaz individual sólo confirma Descarga iniciada.


## Preparación de release — 1 de octubre de 2026

La release reúne los pulidos aprobados de PDF y revisión directiva, sin nuevas migraciones ni cambios de datos. Se validaron 17 pruebas automatizadas (interfaz en StrictMode, cancelación y reapertura, adapter, elegibilidad acumulativa, persistencia, reutilización y ZIP), lint, build y auditoría de dependencias productivas sin vulnerabilidades. La promoción usa los publicadores versionados de PocketBase y worker, respaldo consistente del VPS y publicación del frontend mediante PR dev → master. Se conserva el warning conocido del bundle.


## Publicación del pulido de boletines — 1 de octubre de 2026

PocketBase actualizado mediante publish-pocketbase.ps1, con respaldo consistente /root/pb/deploy_backups/20261001-091649. El ensayo previo sobre una copia reciente aislada y saneada del VPS confirmó cero migraciones pendientes y respuestas 401 sin sesión, 403 con worker incorrecto y 400 para un payload inválido con worker autorizado. Se actualizó el publicador conservando compatibilidad con el frontend anterior. La comparación posterior contra el respaldo verificó igualdad de las 13 tablas de dominio/autorización revisadas, del esquema y del historial de migraciones. No se copiaron datos locales ni se modificaron notas o visados productivos.

Worker publicado mediante publish-pdf-worker.ps1 en /opt/cys-pdf/releases/20261001-091744. Las pruebas bajo cys-pdf con Chromium/Linux confirmaron PDF de 14 páginas, respuesta generated, reutilización con respuesta reused, exposición del resultado por CORS y ZIP con bytes idénticos. La release anterior del worker permanece en /opt/cys-pdf/releases/20260929-063535; el staging /root/cys-pdf-20261001-091744 conserva previous-release y Caddyfile.previous para rollback. Ante una falla del frontend, restaurar el deployment anterior de Vercel; no restaurar la base ni retirar migraciones para revertir sólo estos pulidos.

Aviso operativo observado: apt conserva una advertencia de firma vencida en el repositorio Cloudsmith de Caddy. No impidió instalar/verificar las dependencias ya existentes ni validar y recargar Caddy; se deja registrado para mantenimiento independiente. El warning de tamaño del bundle permanece como deuda conocida.


## Auditoría previa de producción — 3 de octubre de 2026

Se auditó el primer bimestre del ciclo actual mediante SQLite en modo `ro`, `PRAGMA query_only=ON` y una transacción de lectura por SSH. No se llamaron rutas de generación, descarga o consulta de emisiones, porque algunas pueden invalidar registros. No se aplicaron migraciones ni se modificaron notas, fichas, apoyos, visados o emisiones. Se ejecutó el validador `documentDataIssues` del commit e72f4f5 sobre los campos mínimos leídos, sin almacenar números de DNI ni credenciales. El informe nominal y el script de repetición están bajo custodia local fuera de Git y OneDrive, en `C:/pocketbase/audits/pre-salvaguardas-20261003/`.

Resultado de primaria: 84 matrículas; 81 visados vigentes y 81 emisiones DISPONIBLE. Cuatro matrículas regulares visadas carecen de DNI (una de tercero, una de cuarto y dos de sexto); las instantáneas de sus cuatro PDFs también carecen de ese dato. Las otras 77 matrículas visadas cumplen la guarda documental. Tres bajas sin notas, cierres, visado ni PDF presentan apoyos sin especificar; una también carece de DNI. No corresponde asignarles NO ni SIN_CURSADA automáticamente. No se encontraron faltantes de nombre/apellido o unicidad del responsable entre las matrículas auditadas.

Hay tres fichas sin matrícula en el ciclo actual. Sus nombres coinciden con las altas tardías del briefing de ingesta; sólo dos IDs coinciden con los payloads de restauración de la rama grades_bulk_import_analysis. El tercer alumno_id documentado no existe en producción. Es necesario verificar identidad y reconstruir ese payload con la referencia vigente antes de autorizar cualquier restauración. No incorporar identidades ni payloads reales a este documento.

Las 81 instantáneas guardadas no contienen `cursada`. Incorporar el alcance a la huella y actualizar la plantilla exige generar nuevamente los PDFs incluso cuando los datos están completos; no exige renovar los visados académicos. Confirmar posteriormente un rango también invalida emisiones, por lo que primero deben resolverse los alcances y después prepararse los lotes. No confundir este reemplazo de archivos con pérdida de notas. Los PDFs descargados previamente no se actualizan de forma retroactiva.

Secuencia de regularización pendiente:

1. Dirección aporta y verifica los cuatro DNI prioritarios; corregirlos mediante las fichas, conservando los visados académicos.
2. Revisar los rangos de las 84 matrículas y las tres restauraciones. Las fechas administrativas y la falta de notas no autorizan inferir extremos ni cancelaciones. Resolver expresamente las tres bajas sin evaluaciones, incluida la baja mencionada en el briefing.
3. Repetir la auditoría inmediatamente antes de la publicación y registrar cambios desde esta lectura. El informe verifica la guarda documental y la vigencia de los visados; no constituye una auditoría exhaustiva de las calificaciones ni de la autenticidad de los documentos físicos.
4. Tras el ensayo de release y respaldo, aplicar backend compatible, confirmar las cursadas revisadas y restaurar sólo las matrículas verificadas. Publicar frontend/worker y preparar PDFs por curso después de las confirmaciones.
5. Comprobar preservación de notas, cierres y visados; reemplazo de las 81 emisiones y disponibilidad de los boletines elegibles. Mantener identificados los archivos anteriores que dirección ya haya entregado.

Esta auditoría no autoriza ni ejecuta la regularización de datos o el despliegue. El siguiente trabajo requiere la información verificada de dirección para resolver los casos nominales del informe privado.


## Preparación de regularización tras aclaración de dirección — 3 de octubre

Dirección confirmó los tres casos pendientes: una matrícula sin ningún bimestre evaluable, una baja con sólo primero evaluable y una baja con primero y segundo evaluables. Las fechas administrativas ya coinciden en producción; no corresponde recrear esas inscripciones. Se mantiene en blanco el DNI de los cuatro boletines regulares afectados, conservando notas y visados y aceptando el bloqueo documental individual. Esto reemplaza la propuesta inicial de esperar los cuatro DNI como requisito de publicación.

Se transcribieron dos PDFs suministrados por dirección a tres planillas: 30 materias, 150 criterios, tres cierres y dos respuestas de apoyos. Los guiones en llegadas tarde se normalizan a cero por confirmación expresa; apoyos y PPI respetan cada materia del original. La validación en memoria mediante las funciones reales del gateway aceptó los tres payloads. Los documentos, IDs, payloads y revisión nominal están fuera de Git en `C:/pocketbase/audits/regularizacion-20261003/`. No se ejecutaron escrituras productivas.

La carga requiere publicar primero el alcance evaluable, porque el gateway anterior excluye administrativamente a las bajas. Después de confirmar los rangos se incorporan las dos matrículas a la revisión existente de B1 y se escriben sus planillas mediante gateway institucional con precondiciones de revisión. Los ocho visados anteriores del curso se conservan. B2 aún no tiene instancia de carga en ese curso: sus datos deben incorporarse a un borrador autorizado, sin cerrar ni visar la nómina completa a partir de una sola planilla histórica.

La comparación detectó dos criterios del catálogo truncados (Convivencia, quinto criterio; Inglés, tercero). Son prefijos exactos de los textos fuente y su materia/orden coinciden. No se modificó la malla durante esta preparación; su corrección requiere una tarea curricular separada.

## Hito productivo: B1 completo y B2 vacío — 3 de octubre de 2026

La promoción autorizada se completó mediante PR #13 (`b621f162a4c20e4d9bd2924e7fe2a66be6c9f53c`), con ensayo aislado de migración y 26 pruebas, lint y build correctos. Respaldo de PocketBase: `/root/pb/deploy_backups/20261003-093440`. Worker publicado: `/opt/cys-pdf/releases/20261003-093546`. El frontend posterior de PR #14 conserva esta feature e incorpora las herramientas de ingesta de la otra rama.

Se confirmaron por gateway tres alcances indicados por dirección: sin cursada, sólo B1 y B1–B2, conservando sus fechas administrativas. Las dos matrículas evaluables se incorporaron a la revisión existente, se cargaron y visaron individualmente sus boletines de B1 mediante la interfaz institucional. La lectura independiente de producción coincidió con las 20 materias, 100 criterios, dos cierres y dos respuestas de apoyos preparados desde los PDFs. La comparación por ID y todos los campos confirmó que las 867 evaluaciones, 4335 criterios, 81 cierres y 81 visados anteriores permanecen idénticos, al igual que alumnos, responsables y vínculos.

Estado del hito confirmado por dirección: 83 boletines de B1 visados, 887 evaluaciones y 4435 criterios. B2, B3 y B4 tienen cero evaluaciones; B2 se conserva sin boletines ni una nueva entrega. La planilla histórica de B2 preparada queda pendiente y no se aplica en este hito. No se creó ni compartió un enlace de carga para ella.

Los cuatro DNI regulares faltantes permanecen vacíos: conservan sus notas y visados, pero sus PDFs se bloquean hasta completar la documentación. Las otras 81 cursadas siguen por confirmar antes de nuevas entregas; no se infiere B1–B4 de las notas históricas. Las tres fichas sin inscripción requieren su regularización específica antes de incorporarse a futuros períodos. Estos pendientes no invalidan el hito académico de B1 ni autorizan asignar rangos automáticamente.

La aceptación detectó que fechas de calendario almacenadas a medianoche UTC se mostraban un día antes en Buenos Aires. Los adaptadores de alumnos/inscripciones y el modal de alcance preservan el componente YYYY-MM-DD antes de entregarlo a Day.js. No cambia fechas persistidas ni timestamps de concurrencia. La regresión verifica presentación y guardado en la zona horaria argentina.

Los dos PDFs regularizados de B1 se generaron y quedaron DISPONIBLE en el servidor, con archivo y SHA-256 persistidos. Los payloads preparados de B2 se conservan sólo como referencia privada y no forman parte del hito aplicado.

## Promoción del motor de PDF para registros de cursada y cambios de escuela — 23 de octubre de 2026

Se promovió el generador de PDF mediante `deploy/publish-pdf-worker.ps1` hacia `/opt/cys-pdf/releases/20261023-155814`. Esta release incorpora el bundle actualizado de renderizado (`dist-render`), que resuelve la presentación del registro administrativo y pases/cambios de escuela en la página de cierre administrativo para alumnos con cursada parcial (incorporado en `e1aa713`).

El script completó la compilación local, empaquetado, transferencia SCP, instalación y la ejecución de `test-production-worker.mjs` bajo el usuario `cys-pdf`, validando respuesta `200` de middleware, 14 páginas de boletín sintético, ZIP con coincidencia exacta de bytes y recarga limpia de Caddy. La nueva versión de plantilla invalida automáticamente la reutilización de emisiones generadas bajo el hash anterior.

## Arquitectura canónica vigente: Generación 100% stateless en memoria (Noviembre 2026)

Con la migración `1792600000_removed_pdf_emissions_storage.js`, se desmantelaron definitivamente las colecciones `emisiones_boletin` y `emisiones_informe`, eliminando por completo la persistencia física de archivos PDF en el servidor VPS (`pb_data/storage`) y sus endpoints asociados (`POST /emisiones`, `GET /archivo`).

La arquitectura unificada para **Boletines de Primaria** e **Informes de Maestras** es **100% stateless en memoria**:

### 1. Infraestructura compartida (`src/shared/pdf/`)

Toda la lógica de cliente, modales y construcción documental se centraliza en `src/shared/pdf/`:
- **`pdfError.ts`**: normalización y tipado exhaustivo de errores de generación y red (autenticación `401`, autorizaciones `403`, concurrencia `409`, validaciones de elegibilidad documental `422`, límites de tiempo y fallos de servicio).
- **`pdfClient.ts`**: cliente HTTP para comunicación con el worker PDF (`/api/cys/pdf/generar` e `/api/cys/pdf/informe/generar` en producción; `/__cys/pdf-prueba` e `/__cys/pdf-informe` en desarrollo), con reintentos controlados y revalidaciones.
- **`pdfZipBuilder.ts`**: ensamblado de archivos ZIP directamente en la memoria del navegador usando `fflate` (`zipSync` con nivel de compresión 0 para velocidad máxima y mínimo consumo de CPU), resolución determinista de colisiones de nombres (`APELLIDO, NOMBRE - BOLETIN (2).pdf`) y límite de seguridad estricto de 100 MB.
- **`SharedDownloadPdfButton.tsx`**: botón reutilizable para descarga individual con máquina de estados reactiva (inactivo, solicitando render, descargando, error con tooltip contextual).
- **`SharedBatchPdfModal.tsx`**: modal genérico para procesamiento por lote de cursos e instancias completas, con ejecución secuencial por alumno, visualización en tiempo real del progreso, motivos de exclusión y empaquetado final instantáneo en ZIP.

### 2. Flujo de generación individual en caliente (Stateless)

El flujo de generación de un documento PDF (tanto boletín como informe) opera de la siguiente manera:
1. El cliente invoca el worker PDF mediante POST (`/api/cys/pdf/generar` o `/api/cys/pdf/informe/generar`) enviando el identificador del alumno/cursada, período o instancia, y la `huella` esperada, adjuntando la cabecera `Authorization: Bearer <token>` del directivo autenticado.
2. El worker consulta el endpoint de instantánea autoritativa de PocketBase (`GET .../instantanea`) con las credenciales del directivo, validando que el documento exista y sea elegible.
3. El worker renderiza la vista imprimible en una instancia de Chromium headless (`dist-render/boletin-render.html` para boletines o `dist-render/informe-render.html` para informes) inyectando el payload JSON directamente en memoria en `window.__CYS_BOLETIN_SNAPSHOT__` o `window.__CYS_INFORME_SNAPSHOT__`.
4. Tras completar el renderizado gráfico y la captura de páginas en PDF, el worker vuelve a consultar `GET .../instantanea` en PocketBase para verificar que `elegible === true` y que la `huella` SHA-256 no haya mutado durante los segundos que tomó el render. Si los datos cambiaron concurrentemente, se descartan los bytes y se responde con `409 Conflict`.
5. Valida la cantidad esperada de páginas y dimensiones normalizadas A4 usando `pdf-lib`.
6. Devuelve inmediatamente los bytes binarios del PDF en el cuerpo de la respuesta HTTP con las cabeceras `X-CYS-PDF-Result: generated` y `X-CYS-Snapshot-Hash: <hash>`. Ningún archivo ni metadato de emisión se escribe en disco.

### 3. Flujo de generación por lote y armado de ZIP en memoria

Para la descarga masiva por curso o materia:
1. **Preparación secuencial**: `SharedBatchPdfModal` procesa cada alumno elegible uno a uno para no sobrecargar el worker headless Chromium.
2. **Retención en memoria**: Cada PDF generado exitosamente se retiene como `Uint8Array` junto con su `huella` en la memoria del navegador.
3. **Revalidación previa al empaquetado**: Antes de armar el ZIP, `revalidateStudentPdf` realiza una última consulta ligera a PocketBase (`GET .../instantanea`) para cada alumno retenido. Si las notas, apoyos o visados cambiaron mientras se generaban los compañeros del lote, se solicita la regeneración del PDF desactualizado.
4. **Armado instantáneo con `fflate`**: Una vez garantizada la vigencia de todos los alumnos elegibles, `buildInMemoryPdfZip` empaqueta los buffers en memoria en un único archivo ZIP sin compresión (nivel 0), resuelve nombres duplicados agregando sufijos numéricos y dispara la descarga en el navegador con `triggerBlobDownload`.

### 4. Hito productivo y limpieza de almacenamiento en VPS — 12 de noviembre de 2026

El 12 de noviembre de 2026 se promovió la arquitectura stateless en el VPS de producción:
- **Worker PDF (`cys-pdf`)**: publicado en `/opt/cys-pdf/releases/20261112-160411` mediante `deploy/publish-pdf-worker.ps1`, superando la prueba sintética en producción (`{"productionWorker":"ok","boletinPages":13,"informePages":1,"boletinReads":2,"informeReads":2}`) y recarga de Caddy.
- **PocketBase (`pocketbase.service`)**: actualizado mediante `deploy/publish-pocketbase.ps1` con respaldo en `/root/pb/deploy_backups/20261112-160505`, aplicando la migración `1792600000_removed_pdf_emissions_storage.js` y eliminando `pb_hooks/lib/pdfEmissions.js`.
- **Saneamiento de disco (`deploy/cleanup-vps-pdf-storage.ps1`)**: se eliminaron los 8 directorios históricos de emisiones (`cysemissions001`) alojados en `deploy_backups` y `milestones` y se ejecutó `PRAGMA wal_checkpoint(TRUNCATE);`. El peso de `/root/pb/pb_data/storage` quedó en `4.0K`, `/root/pb/deploy_backups` se redujo de `659M` a `72M`, y `/root/pb/milestones` de `59M` a `3.4M`.

### 5. Bifurcación de avisos documentales en 4.° bimestre (flujo en 2 etapas) — 2 de diciembre de 2026

En **4.° bimestre**, por una restricción real de tiempos al cierre del ciclo lectivo, el llenado docente se desglosa en **2 etapas** independientes para optimizar y adelantar los tiempos de visado directivo: primero se entregan y visan las calificaciones (`instancias_carga_boletin`) y, en una segunda instancia, las asistencias finales (`instancias_asistencia_b4`).

Para evitar que el pendiente normal de la 2.ª etapa sature las alertas de legajo incompleto y oculte faltantes reales (DNI, tutor único, apoyos o datos de Página 14 en Altas Tardías), el cliente clasifica `preparacionDocumental.faltantes` por `origen` (`src/modules/boletines/utils/documentReadiness.ts`) **sin alterar el contrato ni el bloqueo del servidor** (`buildDocumentSnapshot` continúa exigiendo `asistencias_b4` entregadas con `422 DATOS_DOCUMENTALES_INCOMPLETOS`):
- **Faltantes documentales reales** (`origen` distinto de `'asistencias_b4'`): mantienen la alerta amarilla `Faltan datos para el PDF` en la libreta (`DocumentReadinessAlert.tsx`), la etiqueta `Faltan datos para PDF` en cada alumno del curso (`RevisionCursoOverview.tsx`) y el estado `Revisar datos` con acción `Completar datos` en el lote (`BatchDocumentModal.tsx`).
- **2.ª etapa de asistencias finales pendiente** (`origen === 'asistencias_b4'`): se comunica mediante avisos informativos azules (`type="info"`) que aclaran explícitamente que se puede visar normalmente y que el PDF se habilitará al entregar las asistencias finales, ofreciendo el acceso `Ir a Asistencias finales` en el banner único del curso, en la libreta individual y en el modal por lote (donde los boletines ya visados sin faltantes reales figuran como `Falta 2.ª etapa (asistencias)`). Si un alumno combina ambos casos, la interfaz muestra ambas notificaciones por separado.

### 6. Política de retención de releases del worker PDF y saneamiento de disco — 14 de diciembre de 2026

El monitoreo diario de salud del VPS detectó un incremento de `+356 MB` el 14 de diciembre de 2026 tras el despliegue de la release `20261213-101330`. La auditoría en producción confirmó que la generación stateless en memoria no deja residuos (`/tmp` privado de `cys-pdf` en `8 KB`, `/var/lib/cys-pdf` en `244 KB`, `/root/pb/pb_data/storage` en `4 KB`), y que el crecimiento provenía exclusivamente de la acumulación sin rotación de releases anteriores en `/opt/cys-pdf/releases/` (`~343 MB` cada una, 12 releases = `4.1 GB`) y directorios de staging en `/root/cys-pdf-*` (`~19 MB` cada uno, 12 stagings = `248 MB`).

Se estableció la estrategia permanente de retención e higiene de despliegues:
- **`deploy/install-pdf-worker.sh`:** tras confirmar que la nueva release supera `http://127.0.0.1:8093/health`, borra `$stage/worker.tar.gz`, poda `/opt/cys-pdf/releases/` conservando `CYS_PDF_KEEP_RELEASES=2` (siempre protegiendo la release activa y la release previa inmediata para rollback rápido) y elimina directorios `/root/cys-pdf-*` antiguos distintos del staging en curso.
- **`deploy/publish-pdf-worker.ps1`:** limpia `/tmp/cys-worker-test.mjs` mediante `trap EXIT` al finalizar la verificación sintética, elimina el staging remoto `$stage` únicamente tras validar la impresión y recargar Caddy con éxito (preservándolo si ocurre un fallo para diagnóstico/rollback), y elimina el tarball temporal local en `finally`.
- **Saneamiento único aplicado el 14 de diciembre de 2026 (previa verificación SHA-256 de `cys-vps-backup-20261214-033113.tar.zst.enc`):** se eliminaron las 10 releases obsoletas del worker (conservando `20261213-101330` activa y `20261207-085907` para rollback), los 12 stagings `/root/cys-pdf-*` y `/tmp/cys-worker-test.mjs`, y se compactó `/root/pb/pb_data/logs.db` mediante `VACUUM` + `PRAGMA wal_checkpoint(TRUNCATE)` (`302 MB` → `20 MB`, `integrity_check: ok`). El uso total de disco en `/` bajó de `13.5 GiB` (`30%`) a `9.7 GiB` (`22%`), recuperando `3.87 GiB` sin afectar `pocketbase`, `cys-pdf` ni `caddy`.



