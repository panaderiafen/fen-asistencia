# Asistencia v5.7.0 — Pedir corrección del tipo de día (ordinaria / feriado)

## Dónde va
1. **Apps Script** (el de Asistencia): abrir el proyecto → archivo `Code.gs` → borrar todo y pegar el `Code.gs` de este zip →
   Guardar → **Implementar → Administrar implementaciones → editar (lápiz) → Versión: Nueva versión → Implementar**
   (así se mantiene la misma URL).
2. **Repo fen-asistencia**: subir `tablet.html`, `admin.html`, `config.js`, `Code.gs` y este README (Add file → Upload files, Commit).

Primero el Apps Script, después el repo.

## Qué cambia
- **Tablet → mis horas → pedir corrección**: nueva opción **"el día era: ordinaria / feriado"**, marcada con lo que quedó
  registrado. Se puede pedir solo el cambio de tipo de día, sin tocar las horas. Para un día sin marca ("me falta"), parte en
  feriado si ese día es feriado.
- **Administración → solicitudes**: la solicitud muestra el cambio ("día: ordinaria → feriado") y trae un selector
  **tipo de día** para aprobarla como corresponde. Al aprobar, el registro queda con ese tipo y el cambio queda en el historial.
- La hoja "solicitudes" suma dos columnas al final (jornada_antes, jornada_pedida); se agregan solas.

## Revisar después de subir
- [ ] La administración y la tablet dicen **v5.7.0** (recargar la tablet).
- [ ] En la tablet, con un PIN de prueba: mis horas → tocar un día → cambiar a "feriado" sin tocar las horas → enviar.
- [ ] En administración → solicitudes aparece "día: ordinaria → feriado"; aprobar y revisar en Registros que quedó feriado.
