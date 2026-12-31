# MsgEater

**MsgEater 0.10.0** · [Instalar en una línea](#instalación) · [Comparar ediciones](docs/EDICIONES.md) · [Novedades](CHANGELOG.md)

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

Lee archivos `.msg`, `.eml` y `.emlx` en Linux y macOS. **Light** sirve para leer un mensaje y revisar sus enlaces. **Full** añade análisis, búsqueda en cabeceras, revisión de hasta 5.000 archivos por lote y exportación. El correo se procesa en tu equipo.

![Ventana principal de MsgEater mostrando un correo y el menú de exportación](assets/screenshots/main-window.png)

## Motivación

En macOS y Linux no hay forma nativa de abrir un `.msg` recibido desde un
entorno corporativo Windows/Outlook. El escenario es habitual: un ticket de
soporte, un correo reenviado por un compañero, un adjunto en un sistema de
gestión de trabajo… y ahí está, un `.msg` que tu sistema no sabe abrir.

Las alternativas existentes no resuelven bien el problema:

- **Instalar Outlook** no es una opción en Linux, y en macOS implica una
  suscripción a Microsoft 365 solo para leer un archivo suelto.
- Los **visores de escritorio** que sí existen suelen romper el formato del
  mensaje (pierden el HTML original, muestran cabeceras a medias), no
  muestran los adjuntos correctamente o son proyectos abandonados/inseguros
  que ejecutan el contenido del correo sin sanitizar.
- Los **conversores y visores online** son, quizás, lo peor de todo: subes un
  correo (a veces confidencial, con datos de clientes o de la empresa) a un
  servidor de terceros del que no sabes nada. ¿Qué hacen con el contenido?
  ¿Cuánto tiempo lo guardan? Las direcciones de correo que extraen
  probablemente terminan alimentando bases de datos de spam, los adjuntos
  quedan expuestos a poder ser copiados o filtrados, y el cuerpo del
  mensaje —que puede contener información sensible— pasa a estar al alcance
  de quien sea que opere ese servicio. A esto se suma que subir un correo
  corporativo a una herramienta no autorizada suele violar directamente las
  políticas de manejo de datos de la empresa, y que muchos de estos sitios
  se sostienen con publicidad agresiva o directamente son una fachada para
  instalar otro software: el "visor gratis" es, en realidad, el producto que
  monetiza tu correo.

MsgEater nace del hartazgo con todo esto: la desconfianza hacia un formato
cerrado y propietario como `.msg`, y la falta de una alternativa decente,
abierta y segura para leerlo sin ceder el control de esos datos a nadie. De
ahí también el nombre y el icono: un Tux que se come los `.msg` para
digerirlos —parsearlos, sanitizarlos— y mostrarlos sin que salgan de tu
equipo.

## Características de Full

### 📬 Visualización

| Característica | Detalle |
|---|---|
| **Formatos de entrada** | `.msg` (Outlook), `.eml` (RFC 5322) y `.emlx` (Apple Mail), con **detección por contenido** (una extensión renombrada se abre igual) |
| **Metadatos completos** | Asunto, remitente, destinatarios (Para/CC/CCO), fechas de envío y recepción |
| **Cuerpo en cascada** | HTML nativo → RTF des-encapsulado (recupera el HTML original de Outlook) → RTF aproximado → texto plano |
| **Imágenes incrustadas** | Las `cid:` se renderizan en su posición; las remotas se bloquean (placeholder) y solo se cargan con un clic, tras un aviso de rastreo |
| **Mensajes anidados** | Un `.msg`/`.eml` adjunto se abre en **ventana propia** para comparar lado a lado |
| **Direcciones de Exchange** | Resuelve el SMTP real en vez del DN X.500 interno (`/o=ExchangeLabs/...`) |
| **Idioma y tema** | Español/inglés según el sistema · claro/oscuro automático |

### 🔒 Seguridad y privacidad

| Característica | Detalle |
|---|---|
| **Contenido hostil** | El cuerpo se sanitiza (DOMPurify) y se aísla en un iframe sandbox sin scripts + CSP restrictiva |
| **Sin red** | Cero tráfico saliente automático: bloqueo en capa de sesión (verificable con `tcpdump`), cero telemetría. La única excepción es la descarga de una imagen remota que tú pidas explícitamente |
| **Imágenes remotas** | Bloqueadas por defecto. Al pulsar el placeholder, un aviso explica el rastreo (píxel de seguimiento: IP, fecha/hora de lectura) antes de descargarla |
| **Anti-phishing** | La URL real de cada enlace se ve al pasar el cursor; el clic exige confirmar antes de salir al navegador, y si el enlace es engañoso la propia advertencia lo explica |
| **Enlaces engañosos** | Cuando el dominio anunciado y el de destino difieren, el panel, el lote y la consola muestran la misma señal. El resaltado en el mensaje es opcional. |
| **Unlink** | Un botón deja todos los enlaces inertes (tachados) para inspeccionar correos sospechosos sin riesgo |
| **Macros ofimáticas** | Detecta si un `.docm`/`.xls`/… trae un proyecto VBA, sin abrirlo ni ejecutarlo |
| **Ruta de entrega** | La cadena `Received` como línea de tiempo legible (origen, saltos, IPs y demoras), con el aviso de que los primeros saltos los puede inventar quien envía |
| **Análisis por consola** | `msgeater --analyze correo.eml`: el mismo análisis sin abrir ventana y sin servidor gráfico (`--json` para encadenarlo). Revisar un buzón entero no se hace correo a correo. [Guía](docs/USER-GUIDE.md#11-analizador-de-línea-de-comandos-sin-ventana) |
| **Adjuntos bajo control** | Solo se escriben a disco por acción explícita; los temporales de "Abrir" se purgan al salir |

### 🛠️ Acciones y exportación

| Característica | Detalle |
|---|---|
| **Lectura en primer plano** | En Full y Light, usa **Buscar** (Ctrl/Cmd+F) y **Revisar sin abrir** para comparar dominios cuando aparezca una alerta. Esc cierra el detalle. |
| **Barra de herramientas de Full** | Abrir, Buscar, Lotes y Exportar quedan visibles. **Más** reúne Guardar como, Copiar, zoom, fondo oscuro, controles de enlaces, análisis, cabeceras, código fuente y cierre del mensaje. |
| **Exportar** (9 formatos) | **PDF** (A4/Carta), **EML**, **PNG** (+copiar al portapapeles), **HTML**, **TXT**, **Markdown**, **MHT** (web con imágenes embebidas), **JSON** (pipelines) y **ZIP** (correo + metadata + cuerpos + adjuntos) |
| **Rutas locales** | JSON y ZIP omiten la ruta de origen por defecto. En la consola, usa `--json --include-path` solo si necesitas la ruta. |
| **Guardar como…** | Un diálogo con **los mismos formatos que Exportar** (+ el original); el formato se decide por la extensión elegida (Ctrl+S) |
| **Copiar con formato** | Copia la selección (o todo el cuerpo) conservando texto enriquecido e imágenes |
| **Adjuntos arrastrables** | Arrastra un adjunto fuera de la app para soltarlo en el gestor de archivos o en un correo nuevo |
| **Accesibilidad** | Zoom del cuerpo y modo de alto contraste (fondo oscuro, texto claro) independientes de la ventana |
| **Imprimir** | Diálogo del sistema sobre el mensaje y su cabecera (Ctrl+P) |
| **Búsqueda** | En el cuerpo (Ctrl+F): resaltado, contador y desplazamiento a la coincidencia |
| **Adjuntos** | Abre o guarda un archivo. **Guardar todos** conserva los archivos existentes y añade un número a los duplicados. |
| **Copiar** | Direcciones con un clic (o todas por campo) · metadatos como texto o JSON |
| **Archivos recientes** | Últimos 10, persistentes, en el menú Archivo |
| **Asociación con el SO** | En Full y Light de escritorio, usa **Asociar archivos** para elegir qué formatos abre cada visor al hacer doble clic (`.msg`, `.eml`, `.emlx`) en macOS y Linux. |

### 🔬 Análisis técnico (vista de código fuente)

| Característica | Detalle |
|---|---|
| **Resaltado de sintaxis** | Cabeceras, etiquetas/atributos HTML y bloques base64, con búsqueda, copiar, imprimir y exportar |
| **Ruta del mensaje** | Cadena `Received` cronológica con la **demora entre saltos** y resultados **SPF/DKIM/DMARC** |
| **Decodificador** | Selecciona base64 o quoted-printable y lo descodifica en el sitio |
| **Propiedades MAPI crudas** | Tabla completa de PidTag del `.msg` (forense) |
| **Diff de sanitización** | Lista exacta de scripts/manejadores que el correo traía y se eliminaron |

## Instalación

### Instalación rápida en una línea

Elige una edición. El instalador detecta el sistema, comprueba el SHA-256 del paquete y actualiza la edición seleccionada. Full y Light pueden convivir.

El instalador muestra la versión instalada y pide confirmación antes de reemplazarla. Si respondes que no, conserva la instalación. Tras instalar, pregunta por separado si quieres retirar otras copias detectadas de esa edición. En macOS busca en `~/Applications` y `/Applications` y ofrece enviar la copia global a la Papelera. En Linux revisa DEB, RPM y el AppImage del instalador. Para automatizar una actualización o reinstalación en el mismo destino usa `--replace`. Esta opción no autoriza retirar duplicados ni volver a una versión anterior.

**Full** incluye análisis, revisión por lotes, consola y exportación.

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/oscarhenriquezg/msgeater/main/scripts/install.sh)"
```

**Light** abre cada correo en **Formato original** con scripts y descargas remotas bloqueados. Si el diseño dificulta la lectura, selecciona **Lectura** para simplificarlo.

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/oscarhenriquezg/msgeater/main/scripts/install.sh)" -- --light
```

[Revisa el script](scripts/install.sh) antes de ejecutarlo. Los comandos consultan la [última publicación estable](https://github.com/oscarhenriquezg/msgeater/releases/latest). Light requiere una publicación que incluya sus paquetes, a partir de 0.9.0. Si la edición falta, el instalador se detiene.

- **Linux x86_64** usa DEB en Debian y derivados, RPM para Full en Fedora y compatibles, y AppImage en los demás casos. Los paquetes nativos requieren `sudo`. Para usar AppImage sin privilegios, añade `-- --appimage` al comando de Full o `--appimage` al de Light. El ejecutable queda en `~/.local/bin`. Si FUSE no está disponible, la entrada del menú usa `--appimage-extract-and-run`.
- **macOS Intel y Apple Silicon** usa el ZIP universal e instala `MsgEater.app` o `MsgEater Light.app` en `~/Applications`. Comprueba el paquete antes de reemplazar una copia anterior. La versión 0.10.0 lleva firma ad hoc y carece de notarización de Apple. El instalador respeta la cuarentena de macOS.

Para comprobar qué instalaría el script desde una copia del repositorio o usar una carpeta de paquetes locales de confianza, ejecuta uno de estos comandos.

```bash
bash scripts/install.sh --dry-run
bash scripts/install.sh --light --dry-run
bash scripts/install.sh --from release/0.10.0
bash scripts/install.sh --from release/0.10.0 --light
```

### Descarga manual y verificación

En [Releases](https://github.com/oscarhenriquezg/msgeater/releases) encontrarás los paquetes de cada versión. Descarga el archivo y `SHA256SUMS` de la misma publicación. [Cómo verificar la descarga y su procedencia](docs/VERIFY-RELEASE.md).

- En Linux abre el DEB o RPM con el gestor de paquetes. Para AppImage, marca el archivo como ejecutable y ábrelo.
- En macOS abre el DMG y arrastra la app a Aplicaciones. Si macOS bloquea el paquete, comprueba la procedencia o [compila una copia local](docs/EDICIONES.md#arquitectura-y-compilación).
- Para leer sin instalar, abre `MsgEater-Light.html` en el navegador. Las imágenes remotas permanecen bloqueadas en esta variante.

## Security & Trust

> La seguridad debe poder verificarse, no darse por sentada.

MsgEater está pensada para abrir correos potencialmente hostiles, así que la
cadena que va del código fuente al binario que ejecutas está pensada para
que un tercero pueda comprobarla — no para que confíes en la palabra del
autor:

| Control | Qué aporta |
| --- | --- |
| **Código abierto (GPL-3.0)** | Todo el código, incluido el de build y CI, es auditable |
| **100% offline, sin telemetría** | Bloqueo de red a nivel de sesión (NFR-03), cubierto por test e2e |
| **CI en cada commit** | Lint, typecheck, tests unitarios y e2e, `npm audit` de producción |
| **[CodeQL](https://github.com/oscarhenriquezg/msgeater/security/code-scanning)** | Análisis estático (SAST) oficial de GitHub sobre el código TS/JS |
| **Dependabot + Dependency Review** | Dependencias vigiladas tanto ya instaladas como al agregar una nueva en un PR |
| **[OpenSSF Scorecard](https://scorecard.dev/viewer/?uri=github.com/oscarhenriquezg/msgeater)** | Evaluación independiente de prácticas de seguridad del repositorio |
| **[OpenSSF Best Practices](https://www.bestpractices.dev/projects/14357)** | Badge *passing*: cumple el conjunto de buenas prácticas de desarrollo de la OpenSSF (proceso, pruebas, reporte de vulnerabilidades, documentación) |
| **SHA-256 (`SHA256SUMS`)** | Cada release permite comprobar que el archivo descargado es *byte a byte* el publicado |
| **SBOM (SPDX)** | Inventario firmado de qué depende cada release, con versiones |
| **GitHub Artifact Attestations** | Prueba criptográfica (Sigstore) de que el binario salió de este repo y este commit — no de un tercero |
| **Escaneo VirusTotal** | **1 malicious / 0 suspicious** de 74 motores en v0.10.0 (última versión escaneada) — [ver informe](https://www.virustotal.com/gui/file/9fb5be632302ae0ac1747107994551b7e4da8e6c51ec8e39423c8070040a883f) · [los 5 instalables + cómo verificarlo tú mismo](docs/VERIFY-RELEASE.md#5-consultar-el-escaneo-de-virustotal-opcional-señal-adicional) |

Ninguno de estos controles por separado — ni siquiera todos juntos —
significa "100% seguro"; cada uno demuestra algo puntual y verificable. El
detalle de qué prueba cada uno está en
**[docs/VERIFY-RELEASE.md](docs/VERIFY-RELEASE.md)**, y el modelo de
protección en tiempo de ejecución (sandbox, sanitización, bloqueo de red)
está en **[SECURITY.md](SECURITY.md)**.

### Redirecciones de confianza y VirusTotal

En **Full**, abre **Más → Redirecciones de confianza**. En **Light**, pulsa **Redirecciones** al pie del mensaje. La lista empieza vacía y se guarda localmente por edición. En el HTML autónomo depende del almacenamiento del navegador.

1. Desde una alerta, pulsa **Agregar intermediario** o escribe un dominio exacto como `nam01.safelinks.protection.outlook.com`. Para todas las regiones de Microsoft, usa la opción de Safe Links.
2. Conserva el parámetro `url` para Outlook. Para un intermediario corporativo, indica el nombre del parámetro que contiene la dirección HTTP o HTTPS. Guarda los cambios. Puedes desactivar o eliminar la regla después.
3. El escudo con flecha indica que el intermediario está autorizado. Pasa el ratón para consultar el destino declarado. Al abrir se conserva el enlace corporativo original. El visor interpreta hasta cinco saltos HTTPS sin seguirlos en red. Un destino opaco, ambiguo o distinto del dominio anunciado conserva el aviso. La regla no certifica la seguridad del sitio.
4. Full permite copiar o pegar reglas en JSON. Los lotes usan las reglas vigentes al iniciarse. Vuelve a procesar un lote para aplicar cambios. La consola sigue usando el análisis sin reglas personales.

Pulsa **SHA-256** junto al adjunto para copiar su huella o consultar el informe de VirusTotal en el navegador. Solo al confirmar se comparte la huella, nunca el archivo. La falta de informe no implica que el archivo sea seguro. **VirusTotal** al pie del mensaje también permite elegir enlaces. Puedes copiar la dirección y abrir el formulario vacío. Revisa su contenido antes de pegarla. Los indicadores consultados pueden hacerse públicos. Evita datos internos, personales y de acceso. [Guía de VirusTotal](https://docs.virustotal.com/docs/searching)

## Limitaciones conocidas (por diseño)

| | |
|---|---|
| RTF→HTML aproximado | Si el mensaje solo trae RTF puro (sin HTML nativo ni encapsulado), la conversión es una aproximación. |
| EML reconstruido | El EML se genera desde las propiedades MAPI; no es byte-equivalente al mensaje SMTP original. |
| Imágenes remotas | Bloqueadas por defecto (placeholder); cargables con un clic tras un aviso de rastreo. Las incrustadas sí se muestran. |
| PNG ≤ 20.000 px | Para correos más largos, la app ofrece truncar o sugiere PDF. |
| Tipos no soportados | Citas, contactos y tareas se informan como no soportados; S/MIME cifrado no puede mostrarse; las firmas se indican pero no se verifican. |

## Uso

La referencia completa de la interfaz externa —invocación por línea de
comandos, entradas aceptadas, todas las acciones con su atajo de teclado y el
esquema de salida de cada formato de exportación— está en
**[docs/USER-GUIDE.md](docs/USER-GUIDE.md)**.

## Desarrollo

```bash
npm ci
npm run fixtures      # genera el corpus de .msg de prueba (sintético)
npm run dev           # arranque con recarga automática
npm test              # unit tests (parser, EML, corpus adversarial)
npm run test:coverage # unit tests con informe de cobertura
npm run build && npx playwright test   # E2E sobre la app construida
npm run package:linux # después de build, genera los paquetes Linux x86_64 de ambas ediciones
npm run package:mac   # después de build, genera DMG y ZIP universales en macOS
```

Para probar con correos reales, copia archivos `.msg` a `tests/fixtures/real/`
(directorio ignorado por git): la suite los recoge automáticamente y
`npx vite-node scripts/report-real.ts` genera un informe de parseo.

### Arquitectura

Electron + TypeScript. El parsing (`@kenjiuno/msgreader` tras un adapter
propio) ocurre en un worker thread del proceso main; el renderer recibe un
documento serializado con HTML ya sanitizado y muestra el cuerpo en un iframe
sandbox sin ejecución de scripts. El bloqueo de red, los diálogos nativos y la
escritura a disco viven exclusivamente en main. Especificación completa en
[SRS-visor-msg-v0.2.md](SRS-visor-msg-v0.2.md).

## Contribuir

Las contribuciones son bienvenidas, en español o en inglés. Los **bugs y
propuestas de mejora** van a [Issues](https://github.com/oscarhenriquezg/msgeater/issues);
las **vulnerabilidades de seguridad, no** — esas siguen el procedimiento
privado de [SECURITY.md](SECURITY.md).

Antes de abrir un *pull request*, lee **[CONTRIBUTING.md](CONTRIBUTING.md)**:
resume el flujo (fork → rama → PR contra `main`, que está protegida y exige
que los checks pasen), los requisitos de lint/typecheck/tests y la política de
que todo cambio de funcionalidad viene con sus tests.

## Licencia

© 2026 Oscar Henríquez. Publicado bajo la **GNU General Public License v3.0
(o posterior)**. El texto completo está en [LICENSE.md](LICENSE.md).

Política de seguridad y reporte de vulnerabilidades: [SECURITY.md](SECURITY.md).

### Software de terceros

MsgEater usa las siguientes bibliotecas de código abierto. Todas sus
licencias son compatibles con la GPL-3.0. Cada una conserva su licencia y sus
derechos de autor originales.

| Dependencia | Uso | Licencia |
| --- | --- | --- |
| [Electron](https://github.com/electron/electron) | Entorno de ejecución de escritorio | MIT |
| [@kenjiuno/msgreader](https://github.com/HiraokaHyperTools/msgreader) | Lectura de archivos `.msg` (CFBF/MAPI) | Apache-2.0 |
| [@kenjiuno/decompressrtf](https://github.com/HiraokaHyperTools/decompressRTF) | Descompresión de RTF comprimido | BSD-2-Clause |
| [rtf-stream-parser](https://github.com/mazira/rtf-stream-parser) | Des-encapsulación de HTML/RTF | MIT |
| [mailparser](https://github.com/nodemailer/mailparser) | Lectura de archivos `.eml`/`.emlx` (MIME) | MIT |
| [DOMPurify](https://github.com/cure53/DOMPurify) | Sanitización del HTML del correo | MPL-2.0 OR Apache-2.0 |
| [jsdom](https://github.com/jsdom/jsdom) | DOM para DOMPurify en el proceso main | MIT |
| [iconv-lite](https://github.com/ashtuchkin/iconv-lite) | Decodificación de juegos de caracteres heredados | MIT |
| [archiver](https://github.com/archiverjs/node-archiver) | Generación de exportaciones ZIP | MIT |
| [parse5](https://parse5.js.org/) | Lectura del HTML para el análisis de enlaces | MIT |
| [ipaddr.js](https://github.com/whitequark/ipaddr.js) | Comprobación de direcciones para imágenes externas | MIT |
| [PostalMime](https://postal-mime.postalsys.com/) | Lectura MIME en Light | MIT-0 |
| [Lucide](https://lucide.dev) (`lucide-static`) | Iconos de la interfaz (inlineados en el build) | ISC |

> El listado completo de licencias de la cadena de dependencias —incluidas las
> de desarrollo— puede generarse con `npx license-checker --production`.
