# Contrato compartido para agentes

Este archivo es la autoridad de trabajo del repositorio para Codex, Google Antigravity y cualquier otro agente. Ninguna herramienta es propietaria del código ni de la arquitectura.

## Contexto obligatorio

Antes de modificar código, consultar:

1. `docs/project-context.md` para el estado funcional y arquitectónico actual.
2. `frontend_guidelines.md` para convenciones de frontend y modelo de datos.
3. `pb_schema.json` antes de cambiar consultas, relaciones o escrituras de PocketBase.
4. `docs/ux-modernization.md` cuando el trabajo afecte layout, estilos, temas o componentes compartidos.
5. `docs/magic-link-gradebook.md` y `docs/pocketbase-api.md` cuando el trabajo afecte boletines, enlaces docentes o sus transiciones de estado.
6. `docs/pocketbase-magic-link-hardening.md` y `deploy/README.md` antes de cambiar hooks, migraciones, reglas o despliegue de PocketBase.
7. `docs/pocketbase-environments.md` antes de crear, probar, promover, revertir o sincronizar cambios entre PocketBase local y el VPS.
8. `docs/landing-production-readiness.md` cuando el trabajo afecte contenido, diseño, recursos o formulario de la landing pública.
9. `docs/branching-strategy.md` antes de crear ramas, integrar cambios, preparar releases o aplicar hotfixes.
10. `docs/student-dataset-ingestion.md` antes de preparar, validar o ingestar datasets masivos de estudiantes y cursada.
11. `docs/gradebook-dataset-ingestion.md` antes de preparar, validar o ingestar calificaciones históricas o generar plantillas de boletines.
12. `docs/primary-attendance-records.md` antes de modificar la gestión de registros de asistencia mensual de primaria.
13. `docs/teacher-reports-plan.md` cuando el trabajo afecte informes de maestras (1.er bimestre, 1.er cuatrimestre o ciclo final de áreas especiales), sus enlaces mágicos, visados o generación de PDF.
14. `docs/ux-patterns-registry.md` cuando el trabajo afecte dinámicas operativas compartidas entre módulos (enlaces mágicos, editores por alumno, tableros de seguimiento, vistas de revisión por curso o decisiones de unificación/ramificación de componentes).
15. `docs/enrollment-exceptions-policy.md` cuando el trabajo afecte Altas Tardías (A.T.), Bajas Tempranas (B.T.), la pestaña `4. Evaluaciones`, el alta de alumnos con excepciones de cursada o el flujo de Baja (`DarDeBajaModal`).
16. `docs/vps-backup-and-disaster-recovery.md` antes de operar sobre el VPS de producción, modificar scripts/timers de respaldo o ejecutar acciones de contingencia y recuperación ante desastres.

## Reglas de trabajo

- Respetar TypeScript estricto y la organización vertical por dominio en `src/modules`.
- Preservar cambios existentes y revisar `git status` antes de editar.
- No desarrollar directamente sobre `master` ni ejecutar merges o `git push` hacia `master` sin instrucción explícita del usuario; verificar `Quality` en verde sobre `dev` antes de promover cambios según `docs/branching-strategy.md`.
- No añadir comentarios en código fuente, archivos de configuración, CSS o HTML. Expresar la intención mediante nombres claros y mantener las decisiones duraderas en `docs/`.
- No duplicar paletas, tipografías, layouts ni estilos compartidos dentro de módulos.
- Usar `MainLayout` únicamente como shell global de `/app` y `SectionLayout` para cada pantalla operativa.
- Mantener `PageHeader` encapsulado por `SectionLayout`; los encabezados de sección llevan icono, título y acciones opcionales, sin subtítulo.
- Priorizar componentes y propiedades nativas de Ant Design antes de crear abstracciones o selectores globales; no envolver controles atómicos (`Button`, `Input`, `Select`, `DatePicker`, `Segmented`) ni sobreescribir su geometría (`borderRadius`, `height`, `fontWeight`) con `style` inline.
- En pantallas operativas de `/app`, reutilizar obligatoriamente las primitivas de composición de `src/shared/ui` (`DataTableCard`, `ContextBanner`, `FilterBar`, `CourseBadge`, `CourseExpandTrigger`, `StageTag`, `ProgressCell`, `RefreshSyncButton`, `StatePanel`) y la paleta `src/shared/utils/courseVisuals.ts` en lugar de recrear tablas, banners de sub-sección, insignias de grado/sala o paneles de carga/vacío en CSS local.
- Aplicar **economía estricta de `Tooltip` (UX limpia por defecto)**: no agregar `<Tooltip>` por iniciativa propia; la regla base es evitar sobreinformar y expresar sólo lo estrictamente necesario (el propietario del proyecto solicitará explícitamente un `Tooltip` cuando considere que hace falta). Prohibido envolver botones con texto visible (`Anterior`, `Siguiente`, `Editar`, etc.), controles con affordance obvia (chevrons de expansión, flechas de orden, lápices inline, encabezados ordenables de tabla con `showSorterTooltip={false}` por defecto en `DataTableCard`) o información ya visible. Reservar `Tooltip` exclusivamente para casos indispensables: (1) desambiguar abreviaturas/códigos compactos (`B1 AL-7`, `A.T.`, `PPI`, semáforos numéricos), (2) sugerencias pedagógicas/diagnósticos (`<BulbOutlined />`, motivos de bloqueo PDF), (3) explicar el motivo de un control deshabilitado o bloqueado (sólo mientras esté bloqueado), y (4) botones de solo-ícono no evidentes o íconos explícitos de ayuda (`?` / `i`), manteniendo siempre `aria-label` para accesibilidad.
- No agregar dependencias de producción sin una necesidad concreta y validada.
- No incorporar secretos ni archivos `.env` al control de versiones.
- No copiar `pb_data` de desarrollo al VPS. Promover cambios mediante migraciones y hooks versionados; toda copia de producción usada localmente debe sanearse según `docs/pocketbase-environments.md`.
- Mantener `deploy/pocketbase-dev-seed` exclusivamente para datos sintéticos locales; nunca incluirlo entre los artefactos del VPS ni introducir allí datos derivados de personas reales.
- Mantener un único editor de boletines compartido y resolver las diferencias entre docentes y dirección mediante políticas de acceso y orígenes de datos.
- Aplicar el **Gate de Paridad UX** (`docs/ux-patterns-registry.md`): al modificar un archivo suscripto a un arquetipo compartido, verificar primero sus invariantes UX y, tras validar la mejora en la feature piloto (antes de cerrar la rama/PR), preguntar explícitamente al usuario si se replica en los módulos hermanos, se promueve un shell visual a `src/shared/` o se registra como pendiente/variante exclusiva, actualizando el registro en el mismo cambio.
- No escribir evaluaciones, criterios ni cierres directamente desde el cliente; toda escritura de planilla debe atravesar el gateway correspondiente al rol y respetar el estado del workflow.
- Ejecutar `npm run lint` y `npm run build` después de cambios de código.
- Tratar el warning actual de tamaño del bundle como deuda conocida; no ocultarlo cambiando el límite sin optimizar la carga.

## Convivencia entre agentes

- Mantener este archivo y los documentos enlazados como única fuente de verdad compartida.
- No crear instrucciones paralelas con contenido duplicado en `.agents/rules`, `.codex` o archivos específicos de proveedor.
- Si una herramienta exige un archivo adaptador, este debe limitarse a apuntar a `AGENTS.md`, sin redefinir reglas.
- Ante una contradicción entre contexto global de una herramienta y este repositorio, prevalecen la petición actual del usuario y luego este archivo dentro del alcance del proyecto.
- Actualizar el documento canónico correspondiente en el mismo cambio cuando evolucione la arquitectura o el modelo funcional.
