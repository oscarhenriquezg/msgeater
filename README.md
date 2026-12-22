# MsgEater

<p align="center">
  <a href="https://github.com/oscarhenriquezg/msgeater/actions/workflows/ci.yml"><img src="https://github.com/oscarhenriquezg/msgeater/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/oscarhenriquezg/msgeater/actions/workflows/codeql.yml"><img src="https://github.com/oscarhenriquezg/msgeater/actions/workflows/codeql.yml/badge.svg" alt="CodeQL" /></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/oscarhenriquezg/msgeater"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapi.scorecard.dev%2Fprojects%2Fgithub.com%2Foscarhenriquezg%2Fmsgeater&label=openssf%20scorecard&query=%24.score&suffix=%2F10" alt="OpenSSF Scorecard" /></a>
  <a href="https://www.bestpractices.dev/projects/14357"><img src="https://www.bestpractices.dev/projects/14357/badge" alt="OpenSSF Best Practices" /></a>
  <a href="https://github.com/oscarhenriquezg/msgeater/releases/latest"><img src="https://img.shields.io/github/v/release/oscarhenriquezg/msgeater" alt="Latest release" /></a>
  <a href="LICENSE.md"><img src="https://img.shields.io/github/license/oscarhenriquezg/msgeater" alt="License" /></a>
</p>

<p align="center">
  <b>Español</b> · <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="https://oscarhenriquezg.github.io/msgeater/"><b>oscarhenriquezg.github.io/msgeater</b></a>
</p>

<p align="center">
  <img src="assets/icon-source/png/MsgEater-256x256.png" alt="Icono de MsgEater" width="128" />
</p>

Abre correos de Outlook (`.msg`), mensajes de Internet (`.eml`) y archivos de Apple Mail (`.emlx`) en **Linux y macOS**, sin instalar Outlook ni subir el correo a un servidor.

- **Light** te permite leer un correo suelto. Puedes revisar a dónde apuntan los enlaces y elegir qué imágenes descargar. También puedes usar Light como archivo HTML portátil.
- **Full** te conviene si necesitas guardar un adjunto, exportar a PDF, consultar cabeceras o revisar una carpeta completa.

> **Disponibilidad.** Light y Full están en pruebas en la rama `main`. La [versión estable v0.8.0](https://github.com/oscarhenriquezg/msgeater/releases/tag/v0.8.0) es anterior a esta división. [Cómo obtener cada edición](#instalación).

## Características por edición

### Lectura y adjuntos

| Función | Light | Full |
|---|---|---|
| Formatos | MSG, EML y EMLX, hasta 50 MiB por archivo | Hasta 500 MiB por MSG y 128 MiB por EML o por mensaje extraído de un EMLX |
| Cuerpo del mensaje | **Lectura** simplifica el diseño. **Formato original** conserva los estilos compatibles | Vista con formato, búsqueda en el cuerpo, zoom y modo oscuro del mensaje |
| Datos visibles | Asunto, remitente, destinatarios y fecha de envío | También muestra la fecha de recepción cuando está disponible y permite copiar los metadatos como texto o JSON |
| Adjuntos | Nombre y tamaño | Abrir, arrastrar y guardar uno o todos. Los mensajes adjuntos compatibles se abren en otra ventana |
| Archivos recientes | Sin historial en la aplicación | Hasta 10 rutas recientes en el menú Archivo |

Ambas ediciones detectan el formato por el contenido, muestran texto, HTML e imágenes incrustadas y recuperan el cuerpo RTF de Outlook cuando es posible. La conversión de RTF sin HTML puede alterar el diseño. La interfaz está disponible en español e inglés.

### Imágenes, enlaces y privacidad

| Control | Light | Full |
|---|---|---|
| Imágenes remotas | **Elegir imágenes** permite marcar algunas o todas las disponibles. Solo HTTPS público, hasta 5 MiB por imagen, sin redirecciones | Pulsa el marcador de cada imagen y confirma la descarga. Admite HTTP y HTTPS, hasta 25 MiB por imagen |
| Enlaces | Bloqueados al abrir cada correo. **Ver enlaces** muestra los destinos. **Habilitar enlaces** permite abrirlos previa confirmación | Muestra el destino y pide confirmación. **Deshabilitar enlaces del mensaje** bloquea todos los enlaces |
| Posibles suplantaciones | Avisa al abrir el correo y permite revisar los destinos sospechosos en una lista | Advierte al confirmar el enlace y permite activar **Resaltar enlaces engañosos** en el cuerpo |

Puedes leer y analizar el correo sin conexión. Ambas ediciones filtran el HTML del correo y bloquean las imágenes remotas de forma predeterminada. Las aplicaciones no envían telemetría. **Descargar una imagen puede revelar tu IP y confirmar la apertura del correo.** Al abrir un enlace, el navegador se conecta al destino.

Los avisos señalan diferencias entre el dominio visible y el real o caracteres que podrían simular otro dominio. Un enlace legítimo de seguimiento también puede generar un aviso. La ausencia de avisos no garantiza que el mensaje sea seguro.

### Análisis y exportación

| Función | Light | Full |
|---|---|---|
| Cabeceras de transporte | No | Buscar por campo o valor, copiar lo visible y consultar SPF, DKIM, DMARC y ARC cuando consten en el mensaje |
| Análisis técnico | No | Ruta de entrega, IP, dominios, URL, hashes SHA-256 de adjuntos y detección de macros VBA |
| Código fuente | No | Resaltado de sintaxis, propiedades MAPI de MSG, cambios al filtrar el HTML y decodificación de base64 y quoted-printable |
| Revisión por lotes | No | Hasta 5.000 archivos por lote, filtros e informe JSON de los archivos procesados |
| Análisis por consola | No | Uno o varios archivos, salida en texto o JSON |
| Imprimir y exportar | No incluye estas herramientas | Impresión, copia con formato y exportación a PDF, EML, PNG, HTML, TXT, Markdown, MHT, JSON y ZIP |

<details>
<summary>Límites de lectura y exportación</summary>

- Las citas, los contactos y las tareas de Outlook quedan fuera del visor de mensajes. Los mensajes cifrados con S/MIME requieren descifrado previo.
- Full limita la vista de cabeceras a 262.144 caracteres y avisa si el contenido puede estar recortado.
- Full limita la altura del PNG a 20.000 píxeles. Para mensajes más largos, usa PDF.

</details>

## Instalación

### Probar Light o Full

En [GitHub Actions](https://github.com/oscarhenriquezg/msgeater/actions/workflows/ci.yml?query=branch%3Amain), abre una ejecución de **CI** completada con éxito en `main`. En **Artifacts**, descarga y descomprime el paquete de tu sistema. Los archivos de prueba pueden caducar.

| Sistema | Light | Full |
|---|---|---|
| Linux · `linux-packages` | `MsgEater-Light-…` en DEB o AppImage | `MsgEater-<versión>-…` en DEB, RPM o AppImage |
| macOS · `macos-packages` | `MsgEater Light.app` en DMG o ZIP | `MsgEater.app` en DMG o ZIP universal |
| Navegador · `msgeater-light` | Abre `MsgEater-Light.html` directamente desde el disco | Solo aplicación de escritorio |

El **HTML portátil de Light** permite leer mensajes y revisar enlaces sin instalación. La descarga selectiva de imágenes y la opción **Abrir con** requieren la aplicación de escritorio.

En Linux, instala el paquete de tu distribución o marca el AppImage como ejecutable. Si falta FUSE 2, puedes iniciar el AppImage con la opción `--appimage-extract-and-run`. En macOS, arrastra la aplicación a **Aplicaciones**. Light puede coexistir con Full. **Full conserva el nombre y el identificador del MsgEater original**, así que Finder podría ofrecer reemplazar la versión anterior.

Los paquetes de prueba para macOS no están notarizados por Apple. Si macOS indica que la aplicación está dañada, descarta esa copia. Puedes [compilar en tu Mac](#desarrollo) y verificar la firma local con las herramientas del sistema.

### Versión estable anterior

Los [instaladores de v0.8.0](https://github.com/oscarhenriquezg/msgeater/releases/tag/v0.8.0) corresponden al visor original. El [script de instalación](scripts/install.sh) descarga la última versión estable y no permite elegir edición. En macOS ese script también retira el atributo de cuarentena de la aplicación. Para comprobar el archivo antes de instalarlo, sigue la [guía de verificación](docs/VERIFY-RELEASE.md).

## Uso

### Light · leer un correo recibido en un ticket

1. Arrastra el archivo al visor o pulsa **Elegir archivo**.
2. Si el texto resulta difícil de leer, usa **Lectura**. Cambia a **Formato original** para consultar la disposición de una tabla o una imagen.
3. Revisa los destinos con **Ver enlaces**. Si necesitas una imagen externa, pulsa **Elegir imágenes** y luego **Cargar selección**. Al cerrar o cambiar de mensaje se restablecen los permisos.

### Full · revisar una carpeta de correos

1. Pulsa **Revisar lote** y selecciona **Elegir archivos** o **Abrir carpeta**. El visor omite las subcarpetas. Si un archivo falla, registra el error y sigue con el siguiente.
2. Filtra por gravedad, señales, adjuntos o errores. Abre un asunto y pulsa **Cabeceras**. Busca `Received` para ver los saltos de entrega. Algunos MSG carecen de cabeceras de transporte.
3. Pulsa `Esc` para cerrar las cabeceras y vuelve a **Revisar lote**. **Guardar lote en JSON** incluye todos los mensajes procesados, aunque haya un filtro activo. El informe contiene nombres de archivo, asuntos y remitentes. Omite los cuerpos y el contenido de los adjuntos.

Full muestra los resultados de autenticación declarados por los servidores en el mensaje. No vuelve a verificar las firmas ni consulta DNS. Un resultado aislado no determina la legitimidad del correo.

![Vista de un mensaje con el menú de exportación disponible en Full](assets/screenshots/main-window.png)

Para analizar varios archivos sin abrir una ventana, usa el [analizador de consola de Full](docs/USER-GUIDE.md#11-analizador-de-línea-de-comandos-sin-ventana). Si `msgeater` está en tu `PATH`, este comando genera un informe.

```bash
msgeater --analyze --json correo.msg aviso.eml > informe.json
```

El código de salida es `0` si no se detectaron señales, `1` si se detectó alguna y `2` si hubo errores de análisis.

Consulta la [guía de ediciones](docs/EDICIONES.md) y la [referencia de acciones, atajos y formatos de Full](docs/USER-GUIDE.md). Al exportar un MSG a EML, Full reconstruye el mensaje a partir de sus propiedades MAPI. Para conservar el archivo original usa **Guardar como** y selecciona el formato original.

<a id="security--trust"></a>

## Seguridad y verificación

| Control | Qué puedes comprobar |
|---|---|
| [CI](https://github.com/oscarhenriquezg/msgeater/actions/workflows/ci.yml) | Pruebas unitarias y de interfaz, auditoría de dependencias de producción y empaquetado en Linux y macOS |
| [CodeQL](https://github.com/oscarhenriquezg/msgeater/security/code-scanning), Dependabot y Dependency Review | Análisis estático del código y revisión de dependencias |
| [Verificación de versiones publicadas](docs/VERIFY-RELEASE.md) | Sumas SHA-256, inventario de dependencias en formato SPDX y procedencia de los binarios mediante GitHub Artifact Attestations |
| **Escaneo VirusTotal** | **0 malicious / 0 suspicious** de 75 motores en v0.8.0 (última versión escaneada) — [ver informe](https://www.virustotal.com/gui/file/7aad4bc40c02a7b009fef477c46f9e35b36c8b4ec5a8a1eecaf0950d0d296262) · [Cómo verificarlo](docs/VERIFY-RELEASE.md#5-consultar-el-escaneo-de-virustotal-opcional-señal-adicional) |

El resultado de VirusTotal corresponde a los instaladores de la versión indicada. No cubre las compilaciones posteriores de Light o Full ni los correos que abres. Consulta el [modelo de seguridad](docs/SECURITY-ARCHITECTURE.md) para conocer las protecciones y sus límites.

## Desarrollo

Desde la raíz del repositorio, con Node.js 22.12 o posterior compatible y npm, instala las dependencias y genera los mensajes sintéticos de prueba.

```bash
npm ci
npm run fixtures
```

| Tarea | Light | Full |
|---|---|---|
| Ejecutar en desarrollo | `npm run start:light` | `npm run dev` |
| Compilar | `npm run build:light` | `npm run build:full` |
| Empaquetar en Linux | `npm run build:light:linux` | `npm run build:linux` |
| Empaquetar en macOS | `npm run build:light:mac` | `npm run build:mac` |
| Compilar y verificar la firma local en el Mac actual | `npm run build:light:mac:local` | `npm run build:full:mac:local` |

`npm run build:light` genera el visor portátil en `dist/MsgEater-Light.html` y la aplicación en `dist/light-app/`. Full se compila en `out/`. Para ejecutar su analizador desde el código compilado usa `npm run analyze -- --json correo.eml`.

### Validar ambas ediciones

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium --only-shell
npm run test:e2e
```

Las pruebas de Electron requieren una sesión gráfica. En Linux sin pantalla usa `xvfb-run -a npm run test:e2e`. Para obtener un informe de cobertura ejecuta `npm run test:coverage`.

### Arquitectura

Las dos aplicaciones usan Electron y TypeScript. Comparten el lector MSG, la conversión de RTF y el filtrado HTML con DOMPurify. Light procesa los mensajes en un Web Worker y usa PostalMime para EML y EMLX. Full usa mailparser en Node.js y un hilo independiente para revisar lotes.

## Contribuir

Lee [CONTRIBUTING.md](CONTRIBUTING.md) antes de enviar cambios. Puedes informar de errores y proponer mejoras en [Issues](https://github.com/oscarhenriquezg/msgeater/issues) en español o inglés. Utiliza mensajes sintéticos o anonimizados. Para reportar una vulnerabilidad en privado, sigue [SECURITY.md](SECURITY.md).

## Licencia

© 2026 Oscar Henríquez. [GNU General Public License v3.0 o posterior](LICENSE.md).

### Software de terceros

Estas son las principales bibliotecas que usa MsgEater. Cada una conserva su licencia y sus derechos de autor.

| Dependencia | Uso | Licencia |
| --- | --- | --- |
| [Electron](https://github.com/electron/electron) | Entorno de ejecución de escritorio | MIT |
| [@kenjiuno/msgreader](https://github.com/HiraokaHyperTools/msgreader) | Lectura de archivos `.msg` (CFBF/MAPI) | Apache-2.0 |
| [@kenjiuno/decompressrtf](https://github.com/HiraokaHyperTools/decompressRTF) | Descompresión de RTF comprimido | BSD-2-Clause |
| [rtf-stream-parser](https://github.com/mazira/rtf-stream-parser) | Extracción de HTML encapsulado en RTF | MIT |
| [PostalMime](https://github.com/postalsys/postal-mime) | Lectura de EML y EMLX en Light | MIT-0 |
| [ipaddr.js](https://github.com/whitequark/ipaddr.js) | Validación de direcciones IP al cargar imágenes en Light | MIT |
| [mailparser](https://github.com/nodemailer/mailparser) | Lectura de EML y EMLX en Full | MIT |
| [DOMPurify](https://github.com/cure53/DOMPurify) | Sanitización del HTML del correo | MPL-2.0 OR Apache-2.0 |
| [jsdom](https://github.com/jsdom/jsdom) | DOM para DOMPurify en el proceso main | MIT |
| [iconv-lite](https://github.com/ashtuchkin/iconv-lite) | Decodificación de juegos de caracteres heredados | MIT |
| [archiver](https://github.com/archiverjs/node-archiver) | Generación de exportaciones ZIP | MIT |
| [Lucide](https://lucide.dev) (`lucide-static`) | Iconos de la interfaz | ISC |
