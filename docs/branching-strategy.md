# Estrategia de ramas y promoción

Actualizado: 2 de diciembre de 2026.

## Objetivo

Git separa la integración cotidiana de la publicación productiva. Los entornos de datos continúan definidos por la configuración local y del VPS; una rama nunca transporta `pb_data`, credenciales ni archivos `.env`.

## Ramas permanentes

| Rama | Rol | Backend permitido | Deployment automático |
| --- | --- | --- | --- |
| `dev` | Integración y validación local | PocketBase local en `127.0.0.1:8090` | Ninguno |
| `master` | Código aprobado de producción | PocketBase del VPS mediante el build de Vercel | Vercel Production |

`master` es la rama predeterminada y productiva. `dev` parte del baseline productivo etiquetado y acumula cambios validados durante el desarrollo.

## Ramas de trabajo

Dado que el proyecto es unipersonal y se desarrolla con asistencia controlada de agentes, las features, correcciones y tareas documentales pueden integrarse mediante commits y push directos a `dev`. Cuando convenga aislar una tarea larga, experimental o paralela (por ejemplo con git worktree), se crea una rama desde `dev` y luego se integra mediante merge o pull request opcional:

```text
dev -> feature/<nombre> -> merge o pull request opcional hacia dev
```

Los nombres deben ser breves y descriptivos. Las ramas temporales se eliminan después de confirmar que su historial quedó integrado.

Cuando una mejora validada impacte un arquetipo UX compartido documentado en `docs/ux-patterns-registry.md`, la propagación de paridad hacia los módulos hermanos (o la promoción de su shell visual a `src/shared/`) puede y debe resolverse dentro de la misma rama o bloque de integración, evitando duplicar ciclos de commits y despliegues.

No se trabaja directamente sobre `master` y no se usa `master` como rama de desarrollo cotidiano.

## Integración en `dev`

Antes de integrar cambios en `dev`, tanto por push directo como por pull request, se debe:

1. Tener alcance identificable y documentación actualizada cuando corresponda.
2. Incorporar el estado vigente de `dev` y resolver conflictos cuando corresponda.
3. Ejecutar `npm run lint` y `npm run build` después de cambios de código. La acción `Quality` ejecuta `npm ci`, auditoría de dependencias productivas, lint y build en cada push y pull request.
4. Haber sido probado contra PocketBase local cuando afecte datos o gateways.
5. No incluir secretos, `.env`, `pb_data` ni datos personales reales.

## Release a producción

Una release se promueve avanzando `master` sobre `dev` mediante fast-forward (`git merge --ff-only dev`) y `git push origin master`. De este modo `master` apunta exactamente al mismo commit validado por `Quality` en `dev`, evita commits de merge redundantes y mantiene ambas ramas sincronizadas sin dejar `dev` desactualizada tras cada publicación. Abrir un pull request de `dev` hacia `master` es opcional y se reserva para releases amplias donde convenga revisar el diff consolidado en GitHub.

1. Confirmar que las features incluidas están aceptadas y que el último commit de `dev` tiene el workflow `Quality` en verde en GitHub Actions.
2. Repetir pruebas integradas contra PocketBase local.
3. Ensayar migraciones y hooks contra una copia aislada y saneada de producción cuando corresponda.
4. Crear el backup productivo y desplegar primero el backend si el cambio es compatible con el frontend vigente.
5. Verificar health, permisos y endpoints del VPS.
6. Promover `dev` a `master` por fast-forward y volver a `dev`:

   ```powershell
   git checkout master
   git pull --ff-only origin master
   git merge --ff-only dev
   git push origin master
   git checkout dev
   ```

   Si `git merge --ff-only dev` falla porque `master` recibió un hotfix todavía no reintegrado, primero incorporar `master` en `dev`, validar y recién entonces repetir la promoción.
7. Esperar el deployment de Vercel y ejecutar la aceptación productiva.
8. Crear un tag anotado (`git tag -a <version> -m "<resumen>"` y `git push origin <version>`) para marcar releases o baselines relevantes cuando corresponda.

Ningún agente debe ejecutar merges ni `git push` hacia `master` por iniciativa propia; toda promoción a `master` requiere instrucción explícita del propietario del repositorio en el turno actual.

Vercel construye y publica únicamente `master`. Mientras no exista un PocketBase de staging, `dev` y las ramas temporales omiten el build de Preview y nunca reciben la URL del backend productivo. Los eventos de pull request pueden dejar un deployment omitido visible en Vercel.

## Hotfixes

Un incidente productivo parte del último `master`:

```text
master -> hotfix/<nombre> -> merge (o pull request opcional) hacia master -> retorno hacia dev
```

Antes de publicar el hotfix en `master`, validar localmente con `npm run lint`, `npm run build` y las comprobaciones correspondientes. Después de publicar el hotfix, su commit debe integrarse inmediatamente en `dev` mediante merge o pull request. Esto evita que la siguiente release reintroduzca el defecto.

## Protecciones esperadas en GitHub

Para `master`:

- permitir merge y push directos controlados por el propietario del repositorio, sin exigir pull request obligatorio ni aprobaciones de terceros;
- mantener `Quality` en cada push y pull request para auditar la integración y conservar trazabilidad en GitHub Actions;
- bloquear force-push y eliminación de la rama.

Para `dev`:

- permitir commits y push directos, sin exigir pull request ni checks previos al push;
- mantener `Quality` en cada push y pull request para detectar fallos de integración antes de promover a `master`;
- bloquear force-push y eliminación de la rama.

Un fallo de `Quality` en `dev` debe corregirse antes de promover cambios a `master`. Aunque `master` admite promoción directa sin pull request obligatorio, continúa prohibido desarrollar directamente sobre `master` y permanecen bloqueados el force-push y el borrado de rama.

## Entorno local

Antes de cargar o modificar datos de prueba:

```powershell
.\deploy\start-pocketbase-dev.ps1
.\deploy\verify-pocketbase-dev.ps1
npm run dev
```

Al crear o abrir un git worktree para una rama de feature:

```powershell
.\deploy\setup-worktree-dev.ps1
npm run dev
```

`setup-worktree-dev.ps1` enlaza `node_modules` desde el repositorio principal mediante un junction NTFS (evitando duplicar paquetes) y copia `.env.development.local`. A su vez, `start-pocketbase-dev.ps1` autoriza peticiones CORS desde los puertos `5173` a `5176` para permitir instancias concurrentes de Vite conectadas al PocketBase local en `127.0.0.1:8090`.

`.env.development.local` debe apuntar a `http://127.0.0.1:8090`. Cambiar de `master` a `dev` no cambia automáticamente el backend: la separación efectiva depende de esta configuración y de usar exclusivamente credenciales locales.

La configuración SMTP local vive en `C:\pocketbase\pb_data`. Una reconstrucción desde cero no incorpora credenciales SMTP desde Git y requiere configurar nuevamente el servidor de correo desde el panel local.
