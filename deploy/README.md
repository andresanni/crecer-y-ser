# Operación de PocketBase en el VPS

Esta carpeta conserva la configuración reproducible del proceso y del proxy. Los archivos aquí versionados reflejan la instancia de producción, pero no incluyen certificados, credenciales, bases de datos ni backups.

La separación entre desarrollo local y producción, incluido el flujo de migraciones, refresco saneado y rollback, se define en `docs/pocketbase-environments.md`.

## Topología

| Componente | Ruta o destino |
| --- | --- |
| Dominio público | `https://alumnos-api.duckdns.org` |
| Caddy | `/etc/caddy/Caddyfile` |
| Unidad systemd | `/etc/systemd/system/pocketbase.service` |
| Ejecutable | `/root/pb/pocketbase` |
| Datos persistentes | `/root/pb/pb_data` |
| Hooks | `/root/pb/pb_hooks` |
| Migraciones | `/root/pb/pb_migrations` |
| Secreto de cifrado | `/root/pb/teacher-link.env` |
| Escucha interna | `127.0.0.1:8090` |

La versión confirmada de PocketBase es `0.22.17` y la de Caddy es `2.11.4`. PocketBase no escucha en una interfaz pública; Caddy termina HTTPS y reenvía al loopback.

## Fuente canónica

- `pb_migrations/`: evolución ejecutable y ordenada del esquema y las reglas.
- `pb_hooks/`: gateway HTTP y autorización de enlaces docentes.
- `pb_schema.json`: snapshot legible del esquema resultante.
- `deploy/pocketbase.service`: unidad systemd vigente.
- `deploy/start-pocketbase-dev.ps1`: lanzador local restringido a loopback.
- `deploy/setup-worktree-dev.ps1`: inicialización de dependencias y entorno local para git worktrees.
- `deploy/setup-pocketbase-dev.ps1`: instalación y reconstrucción local desde cero.
- `deploy/backup-pocketbase-dev.ps1`: backup local cifrado y autenticado.
- `deploy/restore-pocketbase-dev.ps1`: restauración local hacia un destino vacío.
- `deploy/verify-pocketbase-dev.ps1`: health, autenticación, aislamiento y controles del seed.
- `deploy/pocketbase-version.json`: versión, artefactos y checksums oficiales fijados.
- `deploy/pocketbase-dev-seed/`: datos sintéticos exclusivos de desarrollo.
- `deploy/Caddyfile`: proxy vigente.
- `deploy/vps-backup.sh`: respaldo cifrado diario todo-en-uno (local + Google Drive vía `rclone`) con telemetría concisa de disco, swap y OOM del VPS.
- `deploy/vps-backup-notify.py`: notificación diaria por email `[OK]` / `[OK - AVISO]` / `[ERROR]` vía SMTP.
- `deploy/vps-restore-dr.sh`: verificación y restauración ante desastres (seguro por defecto en modo solo lectura).
- `deploy/cys-backup.service` y `deploy/cys-backup.timer`: programación diaria automática a las 03:30.
- `docs/vps-backup-and-disaster-recovery.md`: política canónica de respaldos y protocolo de crisis del VPS.
- `docs/pocketbase-api.md`: contrato HTTP propio.
- `docs/pocketbase-magic-link-hardening.md`: seguridad, pruebas y secuencia de migración.
- `docs/gradebook-workflow-test-plan.md`: matriz funcional, de seguridad y concurrencia posterior al despliegue.
- `docs/concurrency-model.md`: protocolo reusable de revisión, transacción, Realtime y estado local.

Las migraciones `1790364300_added_gradebook_approvals.js` y `1790364400_versioned_curriculum_by_cycle.js` agregan el visado individual y la malla por ciclo. Los hooks `curriculum.pb.js` y `lib/curriculum.js` deben publicarse junto con `teacher_access.pb.js` y `lib/teacherAccess.js`. El publicador y el instalador remoto enumeran estos archivos explícitamente.

La versión quedó desplegada el 26 de septiembre de 2026 con respaldo `/root/pb/deploy_backups/20260926-094932`. El ensayo previo aplicó ambas migraciones sobre una copia aislada de `pb_data` del VPS. Tras el despliegue se comprobaron las migraciones registradas, las nuevas columnas y colección, cero materias sin ciclo, hashes iguales para los cuatro hooks y las dos migraciones nuevas, health `200` y rechazo anónimo `401` en etapas, revisión y configuración. El 27 de septiembre, antes de integrar el pull request #6, se confirmó que los seis hooks y ambas migraciones coincidían con el VPS tras normalizar los finales de línea de Windows. El frontend compatible se publicó en Vercel sin repetir el despliegue de PocketBase.

`pb_data`, los backups, los certificados y cualquier `.env` son estado operativo o secretos y no deben incorporarse al repositorio.

Los scripts locales de backup y restauración son compatibles con Windows PowerShell 5.1 y PowerShell 7. El contenedor `.cysbackup` usa AES-256-CBC, HMAC-SHA256 y PBKDF2-SHA256; la frase de recuperación se conserva únicamente en un gestor de contraseñas externo.

La instancia de desarrollo vive en `C:\pocketbase`, usa el mismo PocketBase `0.22.17` y consume `pb_hooks` y `pb_migrations` desde el checkout. Puede reconstruirse con `deploy/setup-pocketbase-dev.ps1` y se inicia con `deploy/start-pocketbase-dev.ps1`. Nunca usar el `pb_data` local como artefacto de despliegue.

`/root/pb/teacher-link.env` debe pertenecer a `root:root`, tener permisos `0600` y definir `CYS_TEACHER_LINK_KEY` con exactamente 32 caracteres. La unidad systemd lo carga mediante `EnvironmentFile`; perder esa clave impide recuperar enlaces existentes, aunque sus hashes continúan siendo válidos para autenticación.

## Despliegue

Crear un backup consistente antes de cada despliegue. Luego copiar los artefactos a un directorio temporal del VPS, comparar hashes y ejecutar como `root`:

Desde Windows, el flujo reproducible preferido es:

```powershell
.\deploy\publish-pocketbase.ps1
```

El publicador usa SSH en el puerto `22022`, crea un staging único, detiene PocketBase, respalda la base y los hooks vigentes en `/root/pb/deploy_backups/<fecha>`, instala exactamente las migraciones y los hooks del repositorio, reinicia el servicio y reintenta durante una ventana acotada hasta que el health check y la protección autenticada de las rutas nuevas respondan correctamente. Si el proceso se interrumpe mientras PocketBase está detenido, el script remoto intenta iniciarlo mediante su `trap` de salida.

El conjunto de artefactos está enumerado de forma explícita en `publish-pocketbase.ps1` y `apply-pocketbase-workflow.sh`. Hasta reemplazarlo por un manifiesto general, cada migración nueva debe agregarse a ambos scripts y verificarse en el staging antes del despliegue.

El procedimiento manual equivalente es:

```bash
install -d -m 0755 /root/pb/pb_hooks/lib /root/pb/pb_migrations
install -m 0644 staging/pb_hooks/lib/teacherAccess.js /root/pb/pb_hooks/lib/teacherAccess.js
install -m 0644 staging/pb_hooks/teacher_access.pb.js /root/pb/pb_hooks/teacher_access.pb.js
install -m 0644 staging/pb_hooks/lib/contactService.js /root/pb/pb_hooks/lib/contactService.js
install -m 0644 staging/pb_hooks/contacto.pb.js /root/pb/pb_hooks/contacto.pb.js
install -m 0644 staging/pb_migrations/*.js /root/pb/pb_migrations/
install -m 0644 staging/deploy/pocketbase.service /etc/systemd/system/pocketbase.service
install -m 0644 staging/deploy/Caddyfile /etc/caddy/Caddyfile
systemctl daemon-reload
systemctl restart pocketbase
systemctl reload caddy
systemctl --no-pager --full status pocketbase
```

Las migraciones se aplican automáticamente al iniciar por `--automigrate=true`. No reemplazar `pb_data` durante un despliegue.

## Verificación

```bash
curl -fsS https://alumnos-api.duckdns.org/api/health
test "$(curl -sS -o /dev/null -w '%{http_code}' -X POST https://alumnos-api.duckdns.org/api/cys/contacto)" = "400"
journalctl -u pocketbase -n 100 --no-pager
systemctl show pocketbase -p ActiveState -p SubState -p ExecMainStatus -p ExecStart -p WorkingDirectory
```

Además deben probarse la llave vigente, una llave reemplazada, una eliminada, una entrega completada y el rechazo de acceso anónimo a las colecciones protegidas. Nunca pegar secretos reales en logs, documentación o tickets.

La protección optimista puede verificarse sin escribir en producción ejecutando `deploy/test-pocketbase-concurrency.sh` como `root` en el VPS. El script copia `pb_data` a un directorio temporal validado, levanta una instancia aislada en `127.0.0.1:18091`, construye un fixture directivo en esa copia, suscribe Realtime y envía dos cierres diferentes con la misma revisión. La aprobación exige un resultado `200 409`, un único incremento, la persistencia exclusiva del cierre ganador, una instantánea institucional con la revisión confirmada y la recepción del evento realtime. La copia y los procesos temporales se eliminan al salir.

## Recuperación

Si falla el arranque, revisar primero el journal y conservar intacto el backup previo. `pocketbase migrate down 1` sólo debe usarse mientras el servicio está detenido y después de confirmar que la migración que se desea revertir es efectivamente la última aplicada. El rollback no recupera secretos en texto plano: los enlaces continúan autenticándose contra su hash. Restaurar un backup completo sólo cuando la reversión de migración no sea suficiente.


## Generador PDF en el VPS

Despues de publicar PocketBase, ejecutar `./deploy/publish-pdf-worker.ps1`. Construye el bundle de renderizado estático (`dist-render`), crea un archivo temporal fuera del repositorio, instala dependencias fijadas por lockfile y Chromium headless, configura `cys-pdf.service`, valida la generación en memoria y publica las rutas del worker mediante Caddy. Requiere SSH root por el mismo puerto y clave que PocketBase. El primer instalador obtiene Node LTS 24 y verifica el checksum oficial; despliegues posteriores reutilizan `/opt/cys-node` (actualmente 24.21.0).

El generador es **100% stateless en memoria**: no escribe archivos PDF en disco ni interactúa como escritor contra PocketBase. Las colecciones `emisiones_boletin` y `emisiones_informe` fueron eliminadas (migración `1792600000_removed_pdf_emissions_storage.js`). Por esta razón, la clave secreta `CYS_PDF_WORKER_KEY` ya no es requerida. `/etc/cys-pdf.env` conserva únicamente los orígenes HTTP permitidos (`CYS_PDF_ALLOWED_ORIGINS`).

El servicio `cys-pdf` escucha localmente en `127.0.0.1:8093`, ejecuta Chromium con sandbox bajo el usuario sin privilegios `cys-pdf` y limita la memoria a 900 MB. Caddy expone exclusivamente dos rutas HTTP hacia el worker:
- `POST /api/cys/pdf/generar`: generación stateless en caliente de Boletines de Primaria.
- `POST /api/cys/pdf/informe/generar`: generación stateless en caliente de Informes de Maestras.

Sus endpoints internos y health check no se exponen al exterior. `deploy/test-production-worker.mjs` prueba el middleware desplegado con datos y backend sintéticos sin mutar PocketBase productivo. El historial detallado y rollback están en `docs/gradebook-pdf-emission.md`.

### Retención de releases y limpieza de staging del worker PDF

Cada despliegue de `deploy/publish-pdf-worker.ps1` instala `node_modules` completos (`npm ci --include=dev`, necesario por `playwright-core`, `pdf-lib` y `fflate`) más `dist-render` en `/opt/cys-pdf/releases/<releaseId>` (~343 MB por release). Para evitar crecimiento acumulativo del disco en producción y falsas alertas de crecimiento diario:

- **Política de retención (`CYS_PDF_KEEP_RELEASES=2`):** una vez que la nueva release responde `200` en `http://127.0.0.1:8093/health`, `deploy/install-pdf-worker.sh` elimina `$stage/worker.tar.gz`, poda automáticamente las releases obsoletas de `/opt/cys-pdf/releases/` conservando siempre la release activa (`/opt/cys-pdf/current`) y la release previa inmediata para rollback rápido (mínimo 2 releases, ~686 MB constantes en disco), y remueve cualquier carpeta `/root/cys-pdf-*` residual de despliegues anteriores.
- **Limpieza post-verificación:** `deploy/publish-pdf-worker.ps1` elimina `/tmp/cys-worker-test.mjs` al finalizar la prueba sintética (mediante `trap EXIT`), borra el directorio de staging remoto `/root/cys-pdf-<releaseId>` únicamente después de superar la prueba de impresión y la recarga exitosa de Caddy, y limpia el archivo temporal local en Windows en su bloque `finally`. Si una publicación falla antes de completar la validación, el staging remoto y la release anterior permanecen intactos para diagnóstico o rollback.
- **Rollback rápido del worker:** re-apuntar `/opt/cys-pdf/current` a la release previa conservada en `/opt/cys-pdf/releases/` y ejecutar `systemctl restart cys-pdf` (y restaurar `/etc/caddy/Caddyfile` desde el staging fallido o el último backup diario si cambió el proxy).

## Limpieza de Almacenamiento de PDFs en el VPS de Producción

Para sanear el disco del VPS tras la transición a la arquitectura stateless en memoria, se provee el script de mantenimiento `deploy/cleanup-vps-pdf-storage.ps1`:

```powershell
# Modo simulado (diagnóstico sin borrado)
./deploy/cleanup-vps-pdf-storage.ps1 -DryRun

# Modo ejecución (purga física y compactación WAL)
./deploy/cleanup-vps-pdf-storage.ps1
```

El script:
1. Inspecciona el espacio en disco (`df -h /root/pb`) y el peso actual de `pb_data/storage`, `deploy_backups` y `milestones`.
2. Busca exhaustivamente todas las carpetas `cysemissions001` y `cysrptemis00001` dentro de `storage`, backups y milestones.
3. Con `-DryRun`, reporta las rutas encontradas y el espacio que ocupan sin realizar alteraciones.
4. En modo ejecución, elimina de manera segura y exclusiva esos directorios de emisiones obsoletas (manteniendo intactas las bases de datos y migraciones), compacta el WAL de SQLite con `PRAGMA wal_checkpoint(TRUNCATE);` y reporta el espacio recuperado.
5. Adicionalmente, el script de despliegue `deploy/apply-pocketbase-workflow.sh` purga automáticamente estas carpetas en cada nueva release antes y después de tomar el backup de storage.

## Backend de registros de primaria preparado en el worktree

`pb_hooks/attendance.pb.js`, `pb_hooks/lib/attendance.js` y las migraciones `1790900000`, `1790901000`, `1791468903`, `1791470000` forman una unidad con el frontend de asistencias. El publicador y el instalador incluyen los artefactos; actualizar scripts no publica nada. La nueva migración protege las escrituras y exige el gateway para calendario y asistencia. La verificación local aislada se ejecuta con `node --test deploy/test-attendance-http.cjs`, que reconstruye datos sintéticos y ensaya rollback y carreras entre sesiones. Todavía no se aplicó esta feature a la base habitual ni al VPS.
