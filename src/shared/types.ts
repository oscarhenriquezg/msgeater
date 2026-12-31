/**
 * Contrato IPC compartido entre main y renderer (SRS §7.3).
 * Los bytes de los adjuntos nunca cruzan este contrato: el renderer solo ve
 * metadatos; la escritura a disco ocurre en main bajo demanda.
 */

import type { AssociationApi } from './associations';
import type { RulesApi } from './redirects';
import type { ReviewApi } from './review';
import type { Signal } from './forensics';

export type { Signal };

export type BodySource = 'html' | 'rtf-deencapsulated' | 'rtf-converted' | 'plaintext';

export interface MsgRecipient {
  name: string;
  email: string;
  type: 'to' | 'cc' | 'bcc';
}

export interface MsgAttachmentMeta {
  /** Índice estable dentro del .msg, usado para pedir el guardado. */
  id: number;
  fileName: string;
  extension: string;
  size: number;
  /** Adjunto inline usado solo para renderizado (imagen cid:). */
  isInline: boolean;
  /** Content-ID si existe (sin <>). */
  contentId?: string;
  /** Adjunto que es a su vez un mensaje .msg incrustado (OBJ-S2). */
  isEmbeddedMsg: boolean;
  /** Light calcula la huella en el worker. Full la solicita bajo demanda. */
  sha256?: string;
  /** Documento ofimático con un proyecto VBA (macros). Sin analizar: solo se
   *  busca la huella del proyecto en los bytes, nunca se ejecuta nada. */
  hasMacros?: boolean;
}

export interface MsgMetadata {
  subject: string;
  from: { name: string; email: string };
  recipients: MsgRecipient[];
  sentDate?: string; // ISO 8601
  receivedDate?: string; // ISO 8601
  messageClass: string;
  /** OBJ-S1: indicadores extendidos si la librería los expone. */
  importance?: 'low' | 'normal' | 'high';
  hasSignature: boolean; // S/MIME firmado (no verificado), §1.2
}

export interface MsgDocument {
  metadata: MsgMetadata;
  /** HTML sin sanitizar. Aplicar DOMPurify antes de renderizar. */
  bodyHtml: string;
  bodySource: BodySource;
  attachments: MsgAttachmentMeta[];
  /** Ruta del archivo origen (para título de ventana y exportaciones). */
  sourcePath: string;
  /**
   * Cabeceras de transporte crudas, para el análisis de señales de riesgo.
   * Truncadas a MAX_RAW_HEADERS_BYTES; ausentes si el origen no las trae.
   */
  rawHeaders?: string;
  /** Señales de riesgo detectadas (vacío = no se detectó nada, NO "es seguro"). */
  signals?: Signal[];
}

/** Tope de cabeceras que se conservan para análisis (unos KB es lo normal). */
export const MAX_RAW_HEADERS_BYTES = 256 * 1024;

export type LoadErrorCode =
  | 'not-found'
  | 'not-cfbf'
  | 'truncated'
  | 'encrypted'
  | 'unsupported-class'
  | 'too-large'
  | 'parse-error';

export interface LoadError {
  code: LoadErrorCode;
  /** Detalle técnico opcional (clase del mensaje, byte offset, etc.). */
  detail?: string;
}

export type LoadResult =
  | { ok: true; document: MsgDocument }
  | { ok: false; error: LoadError };

export type ExportFormat =
  | 'pdf' | 'eml' | 'png' | 'html' | 'txt' | 'md' | 'mht' | 'json' | 'zip';

export interface ExportRequest {
  format: ExportFormat;
  /** La ruta local sólo se incorpora a JSON y ZIP por elección explícita. */
  includeSourcePath?: boolean;
  /** PNG: aceptar truncado a MAX_PNG_HEIGHT si el contenido lo excede. */
  acceptTruncation?: boolean;
  /** PNG: archivo en disco (defecto) o portapapeles. */
  target?: 'file' | 'clipboard';
}

export type ExportResult =
  | { ok: true; filePath?: string }
  | { ok: false; reason: 'cancelled' | 'error' | 'png-too-tall'; detail?: string; contentHeight?: number };

export interface AttachmentSaveRequest {
  /** ids a guardar; vacío o ausente = todos los no-inline ("Guardar todos"). */
  ids?: number[];
}

export type AttachmentSaveResult =
  | { ok: true; savedPaths: string[] }
  | { ok: false; reason: 'cancelled' | 'error'; detail?: string };

/** Límite FR-13. */
export const MAX_PNG_HEIGHT = 20_000;

/** Resultado de descargar una imagen remota bajo demanda (consentida). */
export type RemoteImageResult =
  | { ok: true; dataUri: string }
  | { ok: false; reason: 'error' | 'too-large' | 'not-image' };

/** API expuesta al renderer vía contextBridge (preload). */
export interface MsgEaterApi extends ReviewApi, RulesApi, AssociationApi {
  refreshSignals(): Promise<Signal[] | null>;
  /** Abre el diálogo nativo de "Abrir archivo" y carga el .msg elegido. */
  openFileDialog(): Promise<LoadResult | null>;
  /** Carga un archivo arrastrado (el renderer solo conoce la ruta). */
  openPath(path: string): Promise<LoadResult>;
  /** Abre un .msg incrustado como documento activo (OBJ-S2). */
  openEmbedded(attachmentId: number): Promise<LoadResult>;
  saveAttachments(req: AttachmentSaveRequest): Promise<AttachmentSaveResult>;
  exportDocument(req: ExportRequest): Promise<ExportResult>;
  showInFolder(path: string): void;
  /** main → renderer: un documento nuevo reemplaza al actual (FR-03). */
  onDocumentLoaded(cb: (result: LoadResult) => void): void;
  /** main → renderer: acciones del menú de aplicación. */
  onMenuAction(
    cb: (
      action:
        | { type: 'open' }
        | { type: 'export'; format: ExportFormat }
        | { type: 'print' }
        | { type: 'find' }
        | { type: 'save-as' }
        | { type: 'zoom'; delta: number }
        | { type: 'source' }
        | { type: 'analysis' }
        | { type: 'about' }
        | { type: 'associate' }
        | { type: 'copy-meta'; as: 'text' | 'json' }
    ) => void
  ): void;
  /**
   * "Guardar como": copia original, PDF, EML, PNG, HTML o TXT según la
   * extensión elegida en el diálogo.
   */
  saveAs(includeSourcePath?: boolean): Promise<ExportResult>;
  /** "Nuevo": descarta el documento de esta ventana en main. */
  clearDocument(): Promise<void>;
  /** Vista de código fuente: cabeceras completas y cuerpo (ventana nueva). */
  viewSource(): void;
  /** Info para el diálogo "Acerca de" (versión, repo, plataforma). */
  getAppInfo(): Promise<{ version: string; repoUrl: string; platform: string }>;
  /**
   * Al inicio: ¿debe ofrecerse asociar los tipos de correo? `offer` es true solo
   * en la ventana principal (Linux) si no están asociados y no se descartó antes.
   */
  checkAssociation(): Promise<{ offer: boolean }>;
  /** El usuario pidió no volver a recibir el ofrecimiento de asociación. */
  dismissAssociationOffer(): void;
  /**
   * Solicita abrir una URL externa en el navegador del sistema; main
   * muestra la advertencia de confianza antes de salir del visor.
   */
  openExternal(url: string): void;
  /** Imprime el documento con el diálogo de impresión del sistema. */
  printDocument(): Promise<ExportResult>;
  /** Copia texto al portapapeles del sistema. */
  copyText(text: string): void;
  /**
   * Descarga una imagen remota previamente bloqueada, bajo consentimiento
   * explícito del usuario. Única excepción al bloqueo de red (NFR-03): main
   * la trae por HTTPS desde una dirección pública y la devuelve como data: URI.
   */
  loadRemoteImage(url: string): Promise<RemoteImageResult>;
  /** Menú nativo Abrir/Guardar para un adjunto (clic en el chip). */
  showAttachmentMenu(attachmentId: number): void;
  /** Arrastrar un adjunto fuera de la app (drag-out nativo a archivos/correo). */
  startAttachmentDrag(attachmentId: number): void;
  /** main → renderer: notificaciones para mostrar como toast (UI-06). */
  onToast(cb: (t: { message: string; path?: string; isError?: boolean }) => void): void;
  /** Locale del sistema para i18n (UI-05). */
  getLocale(): Promise<string>;
  /**
   * Documento de esta ventana, si main ya tiene uno (recarga del renderer,
   * ventana de .msg anidado). Pull en init: inmune a carreras de arranque.
   */
  getCurrentDocument(): Promise<MsgDocument | null>;
  /**
   * SHA-256 de cada adjunto, bajo demanda (el cálculo re-parsea el mensaje,
   * así que no se hace al abrir para no penalizar el arranque). Solo cruzan
   * hashes en hexadecimal, nunca los bytes del adjunto.
   */
  attachmentHashes(): Promise<{ id: number; sha256: string }[]>;
  /** Indicadores (URLs, dominios, IPs, direcciones) del mensaje actual. */
  messageIocs(): Promise<Iocs>;
  /** Ruta de entrega (cadena `Received`) del mensaje actual, en orden cronológico. */
  messageRoute(): Promise<MessageHop[]>;
}

/**
 * Un salto de la cadena `Received`, ya en orden cronológico (el primero es el
 * origen declarado).
 *
 * Advertencia de interpretación: cada servidor AÑADE su propia línea al
 * principio, sin poder verificar las anteriores. Por eso los saltos más
 * antiguos —justo los que dicen de dónde salió el correo— los puede haber
 * escrito íntegramente quien lo envía. Solo los últimos, los añadidos por la
 * infraestructura que recibe, son de fiar.
 */
export interface MessageHop {
  /** Nombre con el que el emisor se anunció (HELO/EHLO). */
  from: string;
  by: string;
  /**
   * Nombre inverso (rDNS) que anotó el servidor receptor, solo si NO coincide
   * con el anunciado: que difieran es justo lo que interesa mirar.
   */
  rdns?: string;
  /** IP del emisor declarada en el salto, si venía. */
  ip?: string;
  /** Fecha del salto en ISO, si se pudo interpretar. */
  date?: string;
  /** Segundos desde el salto anterior (negativo si los relojes no coinciden). */
  deltaSeconds?: number;
}

/** Indicadores de compromiso extraídos del mensaje. */
export interface Iocs {
  urls: string[];
  domains: string[];
  ips: string[];
  emails: string[];
}
