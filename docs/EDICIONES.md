# MsgEater Light y Full

Propuesta funcional y primera implementación sobre el [commit 3e99428](https://github.com/oscarhenriquezg/msgeater/tree/3e99428aff84e42dda2aab50e83046c250947c4a) de MsgEater 0.8.0. Full conserva el identificador y la versión interna de la aplicación existente. Light 0.9.0-preview.1 usa una identidad independiente para poder instalar ambas ediciones. Las descargas de la versión pública 0.8.0 corresponden a la edición anterior.

## Qué edición elegir

| Necesidad | Light | Full |
|---|---|---|
| Abrir un correo recibido en un ticket | Abrir con, menú o arrastre | Doble clic con asociación, menú o arrastre |
| Leer MSG, EML y EMLX | Un archivo a la vez, hasta 50 MiB | Visor de escritorio, límites propios del analizador por formato |
| Leer HTML, RTF de Outlook, texto e imágenes incrustadas | Sí | Sí |
| Consultar remitente, destinatarios y fecha | Sí | Sí |
| Consultar adjuntos | Nombre y tamaño | Guardar, abrir, inspeccionar macros y calcular SHA-256 |
| Enlaces e imágenes remotas | Bloqueo inicial, avisos de suplantación, confirmación de enlaces y selección de imágenes | Confirmación antes de abrir enlaces o descargar imágenes externas |
| Buscar texto | Solo en la variante HTML, con la búsqueda del navegador | Buscador integrado |
| Revisar cabeceras, ruta, origen e indicadores | Fuera de alcance | Panel de cabeceras, análisis y vista de código |
| Revisar varios archivos | Fuera de alcance | Lotes gráficos y analizador por consola |
| Generar informes o exportar | Fuera de alcance | JSON del lote y nueve formatos para mensajes individuales |
| Historial | El visor no guarda una lista de mensajes | Recientes para mensajes abiertos y lista temporal del lote |

**Criterio de producto.** Light debe resolver el caso de abrir un correo suelto de forma local, sin subirlo a un servicio. Full se orienta a quien necesita revisar un conjunto, entender una señal y documentar el resultado. Se mantienen un repositorio, una política de sanitización y un lector MSG compartido. Las etiquetas Light y Full describen las capacidades. No se incorporan licencias comerciales, cuentas ni servicios.

## Light · cómo instalar y leer

- **macOS con Apple Silicon.** Descomprime el ZIP y arrastra MsgEater Light.app a Aplicaciones. La revisión r2 tiene firma ad hoc, sin Developer ID ni notarización. macOS puede impedir su apertura. Si macOS indica que la app está dañada, descarta esa copia y usa la opción de compilación local.
- **Debian, Ubuntu y LMDE de 64 bits para x86.** Abre el paquete DEB con el instalador del sistema o ejecuta `sudo apt install ./MsgEater-Light-amd64.deb` en la carpeta de la descarga.
- **Otras distribuciones Linux x86-64.** Marca el AppImage como ejecutable y ábrelo. Esta opción portátil puede requerir FUSE y su integración con el escritorio depende de la distribución.

1. Usa **Abrir con → MsgEater Light**, arrastra un archivo o presiona ⌘O en Mac o Ctrl+O en Linux. El lector trabaja con un mensaje de hasta 50 MiB y espera hasta 30 segundos por el análisis.
2. **Lectura** reconstruye el cuerpo, las listas y las imágenes incorporadas sin aplicar los estilos del remitente. **Formato original** conserva parte del diseño en un marco aislado sin scripts. Ambas vistas reciben HTML filtrado con DOMPurify.
3. **Elegir imágenes** aparece cuando el correo incluye imágenes externas. Revisa el dominio y la dirección, marca las imágenes que desees o todas las disponibles y pulsa **Cargar selección**. Las direcciones repetidas se descargan una vez. El botón Cancelar mantiene el bloqueo. Descargar puede revelar tu IP y confirmar que abriste el mensaje.
4. **Ver enlaces** permite inspeccionar las direcciones sin visitarlas. Light avisa si el dominio anunciado difiere del destino o si el dominio contiene ciertos caracteres visualmente similares de distintos alfabetos. Una diferencia también puede deberse a un servicio de seguimiento legítimo. El análisis es local y no verifica reputación, redirecciones ni contenido del sitio.
5. **Habilitar enlaces** permite pedir la apertura de un destino HTTP o HTTPS en el navegador. Siempre se muestra el dominio y la URL y se pide confirmación. Desmarca la casilla para volver a bloquearlos.
6. **Cerrar** o **Abrir otro** cancela las descargas pendientes, restablece los controles y descarta el mensaje del visor. No se mantiene una lista de correos recientes dentro de Light.

### Alcance y límites

Las imágenes externas se solicitan desde el proceso de escritorio mediante HTTPS al puerto 443, sin cookies ni redirecciones. Se comprueba la dirección IP resuelta y se fija para esa solicitud. Solo se aceptan tipos de imagen PNG, JPEG, GIF, WebP, AVIF y BMP. El límite es de 5 MiB por imagen y 12 segundos por solicitud. Las imágenes descargadas se mantienen en memoria con un máximo conjunto de 24 MiB en su representación como URL de datos. Se procesan etiquetas de imagen, sin descargar fondos CSS ni recursos de estilos remotos. El servidor puede impedir las descargas directas.

El HTML portátil sigue disponible al compilar. Permite leer sin instalar y revisar enlaces. En navegadores que restringen los clics dentro de un marco aislado usa **Ver enlaces**. La descarga de imágenes externas requiere Light de escritorio. Esta edición de escritorio incluye Electron, que representa la mayor parte del tamaño del paquete.

## Full · macOS

El paquete de prueba para Apple Silicon se llama MsgEater.app y usa el identificador original de MsgEater. Puede coexistir con Light. Si ya tienes instalada la versión anterior de MsgEater, elige conservar ambas copias al mover la nueva a Aplicaciones si deseas mantener la anterior. El sistema puede compartir las preferencias de ambas copias.

La revisión r2 tiene firma ad hoc. La firma de distribución y la notarización de Apple siguen pendientes. Si macOS indica que el paquete está dañado, descarta esa copia. Para compilar en el propio Mac usa `npm ci` seguido de `npm run build:full:mac:local`. El comando comprueba la firma mediante codesign e imprime la ruta de la aplicación solo si se completa la verificación.

## Full · revisión de una carpeta

1. Selecciona **Revisar lote** y luego **Elegir archivos** o **Abrir carpeta**. Las carpetas se leen en un nivel, sin recorrer subdirectorios ni seguir enlaces simbólicos. Se consideran las extensiones MSG, EML y EMLX, sin distinguir mayúsculas. Elegir otro lote reemplaza la lista anterior.
2. La lista muestra el avance y los errores por archivo. Se procesan hasta 5.000 archivos por selección y se avisa si se supera el límite. Un proceso de lectura independiente trabaja de a un archivo por vez, con 30 segundos por archivo. **Detener** conserva las filas ya procesadas. **Volver al visor** deja que el procesamiento continúe.
3. Filtra por gravedad alta, señales, adjuntos o errores. Busca por nombre de archivo, remitente o asunto. Al elegir el asunto se vuelve a leer el original en disco. Si el archivo cambió desde la revisión, el contenido puede diferir. Abre **Revisar lote** para volver a los resultados.
4. **Cabeceras** permite buscar por nombre o contenido, mantener campos repetidos y líneas continuadas, y copiar el resultado. Un MSG puede carecer de cabeceras de transporte. El visor usa las cabeceras del analizador, limitadas a 262.144 caracteres de JavaScript. Para el origen completo consulta la vista de código. SPF, DKIM, DMARC y ARC reflejan lo declarado por los servidores en el mensaje. La aplicación no vuelve a verificarlos.
5. **Guardar lote en JSON** incluye todas las filas procesadas, aunque haya un filtro. Guarda nombre del archivo, asunto, remitente, fecha disponible, cantidad de adjuntos no incrustados, conteos y tipos de señal, o código de error. Omite rutas absolutas, cuerpos y bytes de adjuntos. El archivo contiene datos personales y debe tratarse como información del correo.
6. **Limpiar lista** descarta los resultados temporales. Los originales permanecen en disco. La lista de recientes del visor se administra desde el menú de archivo.

Una señal sirve para priorizar una revisión humana. La ausencia de señales no descarta un correo malicioso. El informe resume los archivos seleccionados y no sustituye una copia de evidencia.

## Arquitectura y compilación

La versión 0.8.0 ya contaba con análisis por consola en `src/main/cli.ts`, análisis de cabeceras en `src/main/headers-analysis.ts` y vista de código en `src/main/sourceview.ts`. Full conserva esos flujos. La cola gráfica reutiliza `computeSignals` en un worker dedicado y aplaza el cálculo de hashes hasta la revisión individual. El proceso principal conserva las rutas. El listado recibe resúmenes y solicita abrir el mensaje por índice.

Light reutiliza MsgAdapter, la conversión RTF, la detección de formato y la política DOMPurify. Para el correo MIME usa PostalMime en navegador. Full mantiene mailparser en Node. Probar los mismos mensajes de referencia en ambos motores es importante porque pueden interpretar de forma distinta mensajes mal formados.

Requiere Node.js 22.12 o posterior compatible con las dependencias del proyecto y npm. La instalación de dependencias y la descarga inicial de Electron requieren conexión.

```bash
npm ci
npm run fixtures
npm run lint
npm run typecheck
npm test
npm run build
npm run start:full
```

| Comando | Resultado |
|---|---|
| `npm run build:light` | Visor Electron en `dist/light-app/` y HTML autónomo en `dist/MsgEater-Light.html` |
| `npm run start:light` | Compilar y abrir Light |
| `npm run build:light:linux` | DEB y AppImage de Light |
| `npm run build:light:mac` | DMG y ZIP de Light en un Mac |
| `npm run build:light:mac:local` | Genera una app para el Mac actual, con firma ad hoc y verificación estricta mediante codesign |
| `npm run build:full` | Aplicación Electron en `out/` |
| `npm run build:linux` | Paquetes de escritorio Linux de Full |
| `npm run build:full:mac:local` | Aplicación para la arquitectura de Node en el Mac actual, firmada localmente y verificada con codesign |
| `npm run build:mac` | Paquetes de escritorio macOS de Full en un Mac |
| `npm run analyze -- --json mensaje.eml` | Análisis por consola después de compilar Full |

Para la prueba de navegador usa `npx playwright install chromium --only-shell` y `npx playwright test light.spec.ts`. Las pruebas de escritorio requieren una sesión gráfica. En Linux con Xvfb se pueden ejecutar ambas suites con `xvfb-run -a npx playwright test`.

## Criterios para una publicación

- Abrir el mismo corpus en ambas ediciones. Incluir MSG ANSI, HTML, RTF, texto, EMLX, imágenes CID, contenido hostil y mensajes truncados. Confirmar que no hay solicitudes HTTP automáticas.
- Probar la instalación, la coexistencia con Full y las asociaciones de archivos en macOS y Linux. Verificar las descargas selectivas con un servidor HTTPS de prueba y comprobar que cambiar de correo cancela las pendientes. Medir arranque y memoria de cada aplicación por separado.
- Validar Full en una sesión nativa de macOS y Linux. Medir lotes de 100, 1.000 y 5.000 mensajes, comprobar que detener libera el lector y que el informe coincide con los procesados. El límite de 5.000 es una decisión de diseño y aún no constituye una prueba de carga.
- Actualizar la versión y la página de descargas, revisar los avisos de terceros y probar la firma y notarización antes de distribuir una versión estable. Los paquetes de esta prueba no tienen certificación de la publicación oficial.

## Próxima iteración propuesta

Priorizar en Full las marcas voluntarias de pendiente y revisado, una nota por correo y la detección de duplicados por hash del archivo. Guardar la sesión únicamente cuando el usuario lo solicite.
