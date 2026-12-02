# fën asistencia · v5.6.1 (fecha de las solicitudes en hora de Chile)

**App:** v5.6.1 · **Apps Script:** v5.6.0 (sin cambios) · 1 de diciembre de 2026

## Qué cambia
- En el panel, "pedida …" de las solicitudes de corrección y de vacaciones muestra la fecha y hora de Chile (por ejemplo "pedida 01-12-2026 22:26"). Antes salía la fecha en horario universal: lo pedido después de las 21:00 aparecía con el día siguiente. El comprobante de vacaciones también usa la fecha de Chile.
- Solo cambian `admin.html` y `config.js`. No hay que tocar Apps Script.

## Instalar
- **GitHub (repo fen-asistencia):** sube `admin.html`, `config.js` y este `README.md`.

## Revisar
- [ ] El pie del panel dice **app v5.6.1**.
- [ ] La solicitud de Camila dice "pedida 01-12-2026 22:26".

# fën asistencia · v5.6.0 (aviso de turno abierto)

**App:** v5.6.0 · **Apps Script:** v5.6.0 · 1 de diciembre de 2026
Sobre la v5.5.0 (ya instalada). Cambian solo `Code.gs` y `config.js`.

## Qué hay de nuevo
- **Aviso de turno abierto.** Cada 15 minutos, Asistencia revisa los turnos sin salida. Si pasaron **más de 2 horas de la salida pactada** de ese día, manda **un correo** (una sola vez por turno) al administrador y a la persona (a su correo anotado en la hoja trabajadores).
  - Si ese día no tiene horario pactado (por ejemplo, un día libre), usa la entrada + la jornada diaria promedio (horas semanales ÷ días laborales).
  - Solo revisa turnos de los últimos 3 días.
  - Si la persona sigue trabajando, no hay que hacer nada. Si olvidó marcar, se corrige como siempre (panel → registros, o "mis horas" → corregir).
- **Horas extra:** no cambian. Se cuentan por semana, con los minutos exactos, y todas quedan autorizadas (decisión del 1 de diciembre).

## Instalar
1. **Apps Script:** reemplaza todo por `Code.gs` (v5.6.0) → guarda → **Implementar → Gestionar implementaciones → ✏️ → Nueva versión → Implementar**.
2. **Una sola vez:** en el editor, arriba, elige la función **`instalarAvisos`** → **Ejecutar**. Google pedirá permiso para "ejecutar cuando no estás presente" (tareas programadas): acéptalo. En el registro debe decir "Listo: se revisarán los turnos abiertos cada 15 minutos".
3. **GitHub (repo fen-asistencia):** sube `config.js` y este `README.md` (y `Code.gs` como respaldo).

## Revisar
- [ ] El pie del panel dice **app v5.6.0**.
- [ ] En Apps Script → **Activadores** (el reloj, a la izquierda) aparece `revisarTurnosAbiertos`, cada 15 minutos.
- [ ] En Apps Script → Configuración del proyecto, la zona horaria es **(GMT-03:00) Santiago**.
- [ ] Cuando un turno quede abierto más de 2 horas después de la salida pactada, llegan los dos correos.

# fën asistencia · v5.5.0 (jornada desde Sistema Fën y saldo de vacaciones)

**App:** v5.5.0 · **Apps Script:** v5.5.0 · 1 de diciembre de 2026
Va junto con **Sistema Fën v0.141.0**. Instala primero esta (Apps Script), después Sistema Fën.

## Qué hay de nuevo
- **La jornada se escribe en Sistema Fën** (Gastos → Equipo → ficha del trabajador → "Jornada y vacaciones"): persona en Asistencia, horas semanales, horario pactado y saldo inicial de vacaciones. Al guardar, Sistema Fën lo envía aquí (acción nueva `setJornada`). Se guarda en la hoja **trabajadores**: horas en la columna D, horario en la J y la columna nueva **K "jornada"** (ingreso, saldo inicial y su fecha).
- **Saldo de vacaciones**: saldo inicial + 1,25 días hábiles por mes completo desde esa fecha − vacaciones autorizadas o firmadas desde esa fecha. Las pedidas (sin autorizar) se muestran aparte y no restan.
  - Tablet → mis horas → **mis vacaciones**: "X días hábiles disponibles" y cómo se calculó.
  - Panel → trabajadores → horario pactado: el saldo de cada persona.
- En el panel, el **horario pactado** de quien ya tiene su jornada en Sistema Fën queda **solo para ver** ("se edita en Sistema Fën"). Quien no la tiene, se sigue editando aquí como antes.
- Acción nueva `fichasJornada` (solo con la sesión del panel admin): entrega a Sistema Fën las personas (sin PIN ni valor hora), su saldo y los **comprobantes firmados** (enlace de Drive), que Sistema Fën copia a los Documentos de la ficha.
- Sistema Fën usa **la misma sesión del panel admin** de este computador (las dos apps están en panaderiafen.github.io). No hay claves nuevas.

## Instalar (en este orden)
1. **Apps Script:** Extensiones → Apps Script → reemplaza todo por `Code.gs` (v5.5.0) → guarda → **Implementar → Gestionar implementaciones → ✏️ → Nueva versión → Implementar**. No pide permisos nuevos.
2. **GitHub (repo fen-asistencia):** sube `tablet.html`, `admin.html`, `config.js` y este `README.md` (y `Code.gs` como respaldo). `cierre.js` no cambia.
3. Recarga la tablet y el panel.

## Revisar
- [ ] El pie del panel dice **app v5.5.0**.
- [ ] Panel abierto con sesión en el mismo computador donde se usa Sistema Fën.
- [ ] Después de guardar una jornada en Sistema Fën: en el panel → trabajadores → horario pactado, esa persona sale con "se edita en Sistema Fën" y su saldo.
- [ ] En la tablet, mis horas → mis vacaciones muestra el saldo.

# fën asistencia · v5.4.0 (vacaciones y cierre del 25)

**App:** v5.4.0 · **Apps Script:** v5.4.0 · 2 de diciembre de 2026
Incluye todo lo de la v5.3.0 (mis horas, horario pactado y solicitudes de corrección): si no instalaste la 5.3.0, instala directamente esta.

## Qué hay de nuevo
- **Vacaciones**
  - Tablet → mis horas → **"pedir vacaciones"**: desde, hasta y comentario. Cuenta los **días hábiles** (lunes a viernes sin feriados; el sábado es inhábil para el feriado legal). La persona puede **retirar** su pedido mientras no esté autorizado. Te llega un correo.
  - Panel → **vacaciones**: autorizar o rechazar (con comentario). Al autorizar se descarga el **comprobante en PDF** con líneas para firmar; el RUT del trabajador se escribe a mano. Después, **"subir firmado"** (PDF, JPG o PNG hasta 8 MB): queda en la carpeta privada de Drive **"fen asistencia · comprobantes de vacaciones"** y el estado pasa a **firmada**. También se puede **anular** (con motivo).
  - Los días de vacaciones autorizadas salen como "vacaciones" en mis horas y en el cierre, y no cuentan como inasistencia.
- **Cierre del 25** (panel → **cierre del 25**, solo contrato; honorarios siguen igual)
  - Del 1 al 25: lo real. Del 26 al fin de mes: el horario pactado, salvo lo que marques por día (vacaciones, permiso, licencia, libre, falta, feriado).
  - **Ajuste del mes anterior**: compara lo que pasó de verdad con lo que se informó en el cierre anterior (horas extra, horas de menos, inasistencias, horas en feriado, bonos) y lo suma o resta. También recoge las correcciones aprobadas después del cierre.
  - **"Cerrar el mes y descargar informe"** guarda lo informado en la hoja **cierres** y descarga el **informe para la contadora** (un PDF resumido con todas las personas). Se puede cerrar de nuevo: reemplaza al anterior, que queda como historial.
- Hojas nuevas (se crean solas): **vacaciones** y **cierres**. Archivo nuevo en el repo: **cierre.js**.
- En `config.js` van los datos de la empresa para el comprobante (`EMPRESA`): revísalos.

## Instalar (en este orden)
1. **Apps Script:** en la planilla real, Extensiones → Apps Script → reemplaza todo por `Code.gs` (v5.4.0) → guarda → **Implementar → Gestionar implementaciones → ✏️ → Nueva versión → Implementar**. Si Google pide permisos de nuevo (Drive, correo), acéptalos.
2. **GitHub (repo fen-asistencia):** sube `tablet.html`, `admin.html`, `config.js`, `cierre.js` y este `README.md` (y `Code.gs` como respaldo).
3. Recarga la tablet y el panel.

## Revisar
- [ ] El pie del panel dice **app v5.4.0**.
- [ ] Tablet: una persona pide vacaciones de prueba → llega el correo → en el panel aparece en **vacaciones** → autorízala → se descarga el comprobante.
- [ ] Sube un PDF de prueba como "firmado" → queda en Drive y en la tablet sale "firmada ✓". (Después puedes anularla.)
- [ ] Panel → **cierre del 25** → elige el mes → revisa los días del 26 al fin de mes y los totales → **descargar informe sin cerrar** para mirarlo antes de cerrar de verdad.

# fën asistencia · v5.3.0 (Mis horas, horario pactado y solicitudes de corrección)

**App:** v5.3.0 · **Apps Script:** v5.3.0 · 2 de diciembre de 2026

## Qué hay de nuevo
- **Tablet → "mis horas"** (después del PIN): cada persona ve **solo lo suyo**:
  - su **horario pactado** por día y sus horas semanales;
  - la **semana día por día**: entrada, salida, horas y diferencia con lo pactado de ese día (flechas para ver hasta 8 semanas atrás);
  - **trabajadas, pactadas y horas extra de la semana** (las extra se cuentan por semana, sobre las horas semanales, igual que antes);
  - **"corregir"** en un registro o **"me falta"** en un día sin marca: escribe la hora correcta y el **motivo (obligatorio)**;
  - **"mis solicitudes"**: pendiente, corregida o rechazada (con la respuesta del administrador).
  - La pantalla se cierra sola tras 3 minutos sin tocarla. El permiso para mirar dura 10 minutos y **no sirve para marcar**.
- **Panel → pestaña "solicitudes"** (con el número de pendientes): aprobar corrige el registro, o agrega el día que faltaba, y deja el antes y el después en `historial_cambios`. Rechazar pide un comentario, que la persona ve. Además llega un correo por cada solicitud nueva.
- **Panel → trabajadores → "horario pactado"**: entrada y salida de cada día (vacío = libre), con la suma semanal para comparar con la planilla.
- En la planilla aparecen solas la hoja **`solicitudes`** y la columna **J "horario"** de `trabajadores` (JSON por día). No se guarda ningún dato personal nuevo.

## Instalar (en este orden)
1. **Apps Script:** en la planilla real, **Extensiones → Apps Script**, reemplaza todo el código por `Code.gs` (v5.3.0) y guarda. **Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva versión → Implementar.** La URL no cambia.
2. **GitHub (repo fen-asistencia):** sube `tablet.html`, `admin.html`, `config.js` y este `README.md` (y `Code.gs` como respaldo).
3. En la tablet (Fully Kiosk), recarga la página.

## Revisar
- [ ] El pie del panel dice **app v5.3.0**.
- [ ] Panel → trabajadores → horario pactado: carga el horario de una persona y guarda.
- [ ] Tablet: una persona entra con su PIN → **mis horas** → ve su horario y su semana.
- [ ] Pide una corrección de prueba → llega el correo → en el panel aparece en **solicitudes** → apruébala → el registro queda corregido y en la tablet sale "corregida ✓".
- [ ] Marcar entrada y salida sigue funcionando igual.

# fën asistencia · v5.2.0 (seguridad + llavero de Fën)

**App:** v5.0.1 · **Apps Script:** v5.2.0 · 2 de octubre de 2026

Es la primera entrega de la Fase 0 de Sistema Fën: cierra las puertas de seguridad de Asistencia sin cambiar cómo trabaja el equipo. La tablet y el panel se ven y se usan igual que antes. Lo único nuevo es que **cada dispositivo se autoriza una vez** con la contraseña del administrador.

## Novedades de v5.2.0 (respecto a v5.1.0)

- Se agregan las funciones `crearClaveServicioGastos` y `crearClaveServicioB2B`, que crean las claves de servicio para que esas apps usen tu misma contraseña de dueño y los PIN.
- Cada app tiene su propia clave: la de Gastos no sirve para B2B ni para Producción.
- **Solo cambia `Code.gs`.** Producción sigue funcionando igual y su clave no cambia.

**Instalar:** reemplaza el código por `Code.gs` → **Implementar → Gestionar implementaciones → ✏️ → Nueva versión → Implementar**. Después ejecuta `crearClaveServicioGastos` cuando instales Gastos, y `crearClaveServicioB2B` cuando instales B2B.

## Novedades de v5.1.0 (respecto a v5.0.1)

Asistencia pasa a ser el "llavero" de Fën: otras apps le preguntan si la contraseña del dueño o el PIN de una persona son correctos. La primera en usarlo es Producción v2.0.0.

- Hay **una sola contraseña de dueño** (la del panel de Asistencia) y **un solo PIN por persona** para todas las apps. Se cambian aquí y valen en todas.
- Cada app se conecta con su propia **clave de servicio**. Se crea con la función `crearClaveServicioProduccion()` y aquí queda guardada solo su huella, en las propiedades del script.
- Los bloqueos son compartidos: 5 intentos fallidos bloquean igual, se hagan desde la tablet, el panel o Producción.
- Se agregó una defensa extra contra nombres de acción raros (`__proto__` y similares).
- **Solo cambia `Code.gs`.** La tablet, el panel y `config.js` siguen igual que en v5.0.1, así que en GitHub solo se actualiza `Code.gs` como respaldo.

### Instalar v5.1.0
1. En la planilla real, ve a **Extensiones → Apps Script**, reemplaza todo el código por `Code.gs` (v5.1.0) y guarda.
2. **Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva versión → Implementar.** La URL no cambia.
3. Elige la función `crearClaveServicioProduccion` y presiona **Ejecutar**. En el **Registro de ejecución** aparece una clave que empieza con `fsv-`. Cópiala directo en Producción (ver el README de Producción) y no la guardes en ningún documento.
4. Comprueba que la tablet sigue marcando: alguien marca entrada y la marca aparece en la planilla.

Si algún día crees que la clave de servicio se filtró, ejecuta otra vez `crearClaveServicioProduccion`: la anterior deja de servir y pegas la nueva en Producción.

## Novedades de v5.0.1 (respecto a v5.0.0)

- **Corrige** el error "Esta versión solo acepta POST" al marcar entrada, que apareció en la prueba. A veces Google desvía la llamada y le llega al script sin datos, sobre todo en navegadores con varias cuentas de Google abiertas. Ahora la app lo detecta y reintenta sola por otra vía.
- **Cada escritura lleva una clave única,** así que aunque llegue dos veces se registra una sola vez: un turno, un bono o un PIN nunca quedan duplicados.
- **Permiso de correo más acotado:** el script ahora pide solo "enviar correos en tu nombre", y ya no "leer, enviar y borrar todos tus correos". Google pedirá autorizar de nuevo una vez.

Solo cambian `Code.gs` y `config.js`; `tablet.html` y `admin.html` son iguales a los de v5.0.0.

## Qué cambia

| Antes (v4) | Ahora (v5) |
| --- | --- |
| La contraseña del panel se comparaba en el navegador, contra un `config.js` público, y seguía siendo la del ejemplo | Se revisa en el Apps Script y se guarda cifrada en las propiedades del script. Tras 5 intentos fallidos, el panel se bloquea 15 minutos |
| Cualquiera con la dirección del script podía cambiar PIN, horas y bonos | Ninguna acción funciona sin sesión. Solo el panel puede editar; la tablet solo marca |
| Los PIN estaban a la vista en la columna H, y la planilla abierta a cualquiera con el enlace | Los PIN quedan cifrados y la planilla se cierra. El panel ya no usa clave de API |
| Un PIN como `0123` quedaba guardado como `123` y no funcionaba | El PIN se guarda como texto. La instalación repara los que perdieron el 0 |
| Marcar entrada o salida solo pedía el correo | Exige haber ingresado el PIN correcto hace menos de 2 minutos. Tras 5 PIN malos, esa persona queda bloqueada 10 minutos |
| Editar un registro reemplazaba la hora original | El antes y el después quedan en la hoja `historial_cambios`. Nada se borra |
| Las acciones viajaban en la URL (con el PIN incluido) | Todo va por POST. Solo si Google desvía la llamada, la app reintenta por la URL, y aun así exige sesión |
| — | Sección **Seguridad** en el panel: cambiar la contraseña y ver o revocar dispositivos |

## Archivos

```
tablet.html   pantalla de marcación (Fully Kiosk)
admin.html    panel de administración
config.js     configuración pública: ya no lleva ninguna clave
Code.gs       Apps Script v5 (reemplaza al v4 completo)
pruebas/      simulador, pruebas automáticas y capturas (no hace falta subirla al repo)
```

`logosecundario.jpg` y la carpeta `fotos/` del repo no cambian.

## Instalación

Conviene hacerla fuera de horario, porque la tablet y el script deben actualizarse juntos.

### 1. Probar primero en una copia (15 minutos)
1. En Drive, abre la planilla **fen asistencia** y ve a **Archivo → Crear una copia**. Llámala `fen asistencia PRUEBA`. La copia trae su propio Apps Script.
2. En la copia, ve a **Extensiones → Apps Script**. Reemplaza todo el código por `Code.gs` y guarda.
3. Elige la función `instalarSeguridad` y presiona **Ejecutar**. Acepta los permisos. En el **Registro de ejecución** aparece la contraseña inicial: anótala.
4. Ve a **Implementar → Nueva implementación → Aplicación web**, con "Ejecutar como: Yo" y "Acceso: Cualquier persona". Copia la URL.
5. En el repo, crea una carpeta `prueba/` con `tablet.html`, `admin.html` y `config.js`. En `prueba/config.js` cambia `APPS_SCRIPT_URL` por la URL del paso 4.
6. Revisa la lista de verificación de más abajo en `panaderiafen.github.io/fen-asistencia/prueba/admin.html` y `.../prueba/tablet.html`.

### 2. Pasar a producción
1. **Respaldo:** haz otra copia de la planilla real (`fen asistencia RESPALDO 2026-10`). Contiene los PIN sin cifrar, así que bórrala apenas confirmes que todo funciona (paso 3.3).
2. En la planilla real, ve a **Extensiones → Apps Script**, reemplaza el código por `Code.gs` y guarda.
3. Ejecuta `instalarSeguridad` y anota la contraseña inicial.
4. Ve a **Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva versión → Implementar**. Así la URL no cambia.
5. Sube `tablet.html`, `admin.html` y `config.js` a la raíz del repo, reemplazando los de v4.
6. En la tablet, recarga la página e ingresa la contraseña inicial y un nombre (por ejemplo "Barros Arana"). Queda autorizada por un año.
7. En el panel, entra con la contraseña inicial y cámbiala en **trabajadores → seguridad**.

### 3. Cerrar lo que quedó abierto
1. **Planilla privada:** en la planilla real, ve a **Compartir → Acceso general → Restringido**. El panel v5 ya no la lee directamente, así que no necesita estar abierta.
2. **Clave de API:** en [console.cloud.google.com](https://console.cloud.google.com) → **APIs y servicios → Credenciales**, elimina la clave de API que estaba en el `config.js` antiguo. De las apps que revisé, solo Asistencia la usaba.
3. **Respaldo:** cuando todo funcione, borra la copia de respaldo del paso 2.1 y vacía la papelera.
4. **Recomendado:** como los PIN estuvieron legibles, asigna PIN nuevos desde el panel en **trabajadores → gestión de PINs**.

### Si algo sale mal
- **La tablet no marca:** revisa que `config.js` tenga la URL correcta y que la implementación sea una "Nueva versión".
- **Olvidaste la contraseña:** en el editor de Apps Script, ejecuta `restablecerClaveAdmin`. Crea una nueva, la muestra en el registro y cierra todas las sesiones, así que hay que autorizar la tablet de nuevo.
- **Volver a v4:** en **Gestionar implementaciones**, elige la versión anterior y restaura los HTML anteriores desde el historial de GitHub. Como v5 cifró los PIN, v4 no podrá leerlos: tendrías que asignarlos de nuevo en la planilla.
- **Fully Kiosk:** si está configurado para borrar los datos del navegador al reiniciar, la tablet pedirá autorización cada vez. Desactiva **Clear Cache/Web Storage on Reload**.

## Lista de verificación en la copia de prueba

- [ ] La tablet pide autorización; una contraseña mala da error y la correcta muestra al equipo.
- [ ] Una persona marca entrada con su PIN y aparece en la planilla de prueba con su nombre.
- [ ] Un PIN que empieza con 0 funciona.
- [ ] Un PIN incorrecto avisa "PIN incorrecto".
- [ ] La misma persona marca salida y se calculan las horas.
- [ ] El panel rechaza la contraseña `CAMBIA_ESTA_CLAVE` y acepta la inicial.
- [ ] En **resumen**, **contrato** y **honorarios**, los números coinciden con los de v4 para el mismo mes.
- [ ] Editar un turno deja una fila en `historial_cambios` con el antes y el después.
- [ ] Asignar un PIN deja en la columna H un texto que empieza con `h1$`.
- [ ] En **seguridad** aparecen el computador y la tablet. Al revocar la tablet, esta vuelve a pedir autorización.
- [ ] Abrir `URL_DEL_SCRIPT?action=setPin&email=x&pin=1234` en el navegador no cambia nada y responde "Solicitud sin datos".

## Pruebas automáticas

Corren en un simulador de Apps Script con datos ficticios: sin internet y sin tocar tus planillas.

```
node --test pruebas/asistencia/backend.test.js        # 20 pruebas del script
NODE_PATH=$(npm root -g) node --test pruebas/asistencia/e2e.test.js   # 9 pruebas en navegador + capturas
```

Las capturas quedan en `pruebas/capturas/asistencia/`: tablet en 1280 px y en celular, y panel en 1440 px y en celular.

Estas pruebas no cubren el envío real del correo con PDF de `solicitarEstado` (que no cambió respecto a v4) ni la velocidad real de Google: un ingreso al panel puede tardar 1 o 2 segundos más que antes, por el cifrado.
