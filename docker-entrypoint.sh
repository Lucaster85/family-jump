#!/bin/sh
set -e

case "$1" in
  web)
    # Aplica las migraciones pendientes y recién después levanta el servidor.
    node dist/migrate.cjs
    exec node server.js
    ;;
  worker)
    # Espera a que el esquema esté al día y arranca (el propio worker lo controla).
    exec node dist/worker.cjs
    ;;
  *)
    echo "Servicio desconocido: '$1'. Usá 'web' o 'worker'." >&2
    exit 1
    ;;
esac
