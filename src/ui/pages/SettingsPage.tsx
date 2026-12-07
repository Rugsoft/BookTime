import { useRef, useState, type ChangeEvent } from 'react';
import { BackupError, parseBackup, type BookTimeBackup } from '@/domain/backup';
import { db } from '@/infrastructure/db';
import {
  downloadBackup,
  importBackup,
  type ImportMode,
} from '@/infrastructure/backupRepository';
import {
  loadGoogleBooksApiKey,
  saveGoogleBooksApiKey,
} from '@/infrastructure/googleBooksKey';
import { isWakeLockSupported } from '@/infrastructure/wakeLock';
import { useFocusModeStore } from '@/state/useFocusModeStore';
import { useReadingScheduleStore } from '@/state/useReadingScheduleStore';
import { useTimerStore } from '@/state/useTimerStore';

const WEEKDAYS = [
  { day: 1, label: 'L', name: 'Lunes' },
  { day: 2, label: 'M', name: 'Martes' },
  { day: 3, label: 'X', name: 'Miércoles' },
  { day: 4, label: 'J', name: 'Jueves' },
  { day: 5, label: 'V', name: 'Viernes' },
  { day: 6, label: 'S', name: 'Sábado' },
  { day: 0, label: 'D', name: 'Domingo' },
] as const;

interface PendingImport {
  backup: BookTimeBackup;
  fileName: string;
}

interface StatusMessage {
  text: string;
  error: boolean;
}

export function SettingsPage() {
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [message, setMessage] = useState<StatusMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleKey, setGoogleKey] = useState(
    () => loadGoogleBooksApiKey() ?? '',
  );
  const [keyMessage, setKeyMessage] = useState<StatusMessage | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const wakeLockSupported = isWakeLockSupported();
  const wakeLockEnabled = useFocusModeStore((s) => s.wakeLockEnabled);
  const setWakeLockEnabled = useFocusModeStore((s) => s.setWakeLockEnabled);
  const activeWeekdays = useReadingScheduleStore((s) => s.activeWeekdays);
  const toggleWeekday = useReadingScheduleStore((s) => s.toggleWeekday);

  async function handleExport() {
    setBusy(true);
    setMessage(null);
    try {
      const { books, sessions } = await downloadBackup();
      setMessage({
        text: `Backup descargado: ${books} ${books === 1 ? 'libro' : 'libros'} y ${sessions} ${sessions === 1 ? 'sesión' : 'sesiones'}.`,
        error: false,
      });
    } catch {
      setMessage({ text: 'No se pudo generar el backup.', error: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setMessage(null);
    setConfirmReplace(false);
    try {
      const backup = parseBackup(await file.text());
      setPending({ backup, fileName: file.name });
    } catch (error) {
      setPending(null);
      setMessage({
        text:
          error instanceof BackupError
            ? error.message
            : 'No se pudo leer el archivo seleccionado.',
        error: true,
      });
    }
  }

  async function handleImport(mode: ImportMode) {
    if (!pending) return;

    setBusy(true);
    setMessage(null);
    try {
      const result = await importBackup(pending.backup, mode);
      const activeBookId = useTimerStore.getState().activeBookId;
      if (activeBookId) {
        const books = await db.books.toArray();
        if (!books.some((book) => book.id === activeBookId)) {
          useTimerStore.getState().selectBook(null);
        }
      }
      setPending(null);
      setConfirmReplace(false);
      setMessage({
        text:
          mode === 'replace'
            ? `Backup restaurado: ${result.books} ${result.books === 1 ? 'libro' : 'libros'} y ${result.sessions} ${result.sessions === 1 ? 'sesión' : 'sesiones'}.`
            : `Importados ${result.books} ${result.books === 1 ? 'libro' : 'libros'} y ${result.sessions} ${result.sessions === 1 ? 'sesión' : 'sesiones'} nuevos (${result.skipped} omitidos).`,
        error: false,
      });
    } catch {
      setMessage({
        text: 'No se pudo importar el backup. No se realizaron cambios.',
        error: true,
      });
    } finally {
      setBusy(false);
    }
  }

  function handleSaveKey() {
    const saved = saveGoogleBooksApiKey(googleKey);
    setKeyMessage(
      saved
        ? {
            text: googleKey.trim()
              ? 'Clave guardada en este navegador.'
              : 'Clave eliminada de este navegador.',
            error: false,
          }
        : {
            text: 'No se pudo guardar la clave en el almacenamiento de este navegador.',
            error: true,
          },
    );
  }

  function handleRemoveKey() {
    setGoogleKey('');
    saveGoogleBooksApiKey('');
    setKeyMessage({ text: 'Clave eliminada de este navegador.', error: false });
  }

  return (
    <section className="flex flex-col gap-6">
      <header>
        <p className="text-xs font-medium uppercase tracking-wider text-on-surface-variant">
          Preferencias de BookTime
        </p>
        <h1 className="font-headline text-3xl font-semibold tracking-tight text-on-surface lg:text-4xl">
          Ajustes
        </h1>
      </header>

      <article className="flex flex-col gap-5 rounded-2xl border border-outline-variant bg-surface-container-lowest p-6">
        <div className="flex items-start gap-3">
          <span
            className="material-symbols-outlined text-2xl text-primary"
            aria-hidden="true"
          >
            backup
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-xl font-semibold text-on-surface">
              Copia de seguridad
            </h2>
            <p className="max-w-2xl text-sm text-on-surface-variant">
              Tus libros y sesiones se guardan solo en este navegador. Exporta un
              archivo JSON para conservarlos o importarlo en otro dispositivo.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExport}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-on-primary transition-colors duration-150 hover:bg-primary-container disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-xl" aria-hidden="true">
              download
            </span>
            Exportar JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-full border border-outline px-4 py-2.5 text-sm font-medium text-on-surface transition-colors duration-150 hover:bg-surface-container disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-xl" aria-hidden="true">
              upload
            </span>
            Importar JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFile}
            className="hidden"
            aria-label="Archivo de backup JSON"
          />
        </div>

        {message && (
          <p
            role={message.error ? 'alert' : 'status'}
            className={`text-sm ${message.error ? 'text-error' : 'text-tertiary'}`}
          >
            {message.text}
          </p>
        )}

        {pending && (
          <div className="flex flex-col gap-4 rounded-xl border border-outline-variant bg-surface-container p-4">
            <p className="text-sm text-on-surface">
              <span className="font-medium">{pending.fileName}</span>:{' '}
              {pending.backup.books.length}{' '}
              {pending.backup.books.length === 1 ? 'libro' : 'libros'} y{' '}
              {pending.backup.sessions.length}{' '}
              {pending.backup.sessions.length === 1 ? 'sesión' : 'sesiones'}.
            </p>

            {confirmReplace ? (
              <>
                <p className="text-sm font-medium text-error">
                  Esto borrará todos tus libros y sesiones actuales y los
                  sustituirá por los del archivo. No se puede deshacer.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => handleImport('replace')}
                    disabled={busy}
                    className="rounded-full bg-error px-4 py-2.5 text-sm font-medium text-on-error transition-colors duration-150 disabled:opacity-60"
                  >
                    Confirmar reemplazo
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReplace(false)}
                    disabled={busy}
                    className="rounded-full border border-outline px-4 py-2.5 text-sm font-medium text-on-surface"
                  >
                    Volver
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => handleImport('merge')}
                  disabled={busy}
                  className="rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-on-primary transition-colors duration-150 hover:bg-primary-container disabled:opacity-60"
                >
                  Fusionar (conservar lo actual)
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReplace(true)}
                  disabled={busy}
                  className="rounded-full border border-outline px-4 py-2.5 text-sm font-medium text-on-surface transition-colors duration-150 hover:bg-surface-container-high"
                >
                  Reemplazar (borrar lo actual)
                </button>
                <button
                  type="button"
                  onClick={() => setPending(null)}
                  disabled={busy}
                  className="rounded-full px-4 py-2.5 text-sm font-medium text-on-surface-variant"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        )}
      </article>

      <article className="flex flex-col gap-5 rounded-2xl border border-outline-variant bg-surface-container-lowest p-6">
        <div className="flex items-start gap-3">
          <span
            className="material-symbols-outlined text-2xl text-primary"
            aria-hidden="true"
          >
            key
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-xl font-semibold text-on-surface">
              Google Books
            </h2>
            <p className="max-w-2xl text-sm text-on-surface-variant">
              Sin clave, Google limita las búsquedas anónimas y puede responder
              con error. Si pegas tu propia clave de la API, BookTime la guarda
              solo en este navegador y la envía únicamente a Google: nunca forma
              parte de la aplicación.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-outline-variant pt-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-on-surface">
              Clave de la API
            </span>
            <input
              type="password"
              value={googleKey}
              onChange={(event) => setGoogleKey(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder="AIza..."
              className="rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 font-mono text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </label>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleSaveKey}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-on-primary transition-colors duration-150 hover:bg-primary-container"
            >
              <span
                className="material-symbols-outlined text-xl"
                aria-hidden="true"
              >
                save
              </span>
              Guardar clave
            </button>
            <button
              type="button"
              onClick={handleRemoveKey}
              className="inline-flex items-center gap-2 rounded-full border border-outline px-4 py-2.5 text-sm font-medium text-on-surface transition-colors duration-150 hover:bg-surface-container"
            >
              Quitar clave
            </button>
          </div>

          <p className="text-xs text-on-surface-variant">
            Se guarda en el almacenamiento local de este navegador. Si borras los
            datos del sitio, se pierde.
          </p>

          {keyMessage && (
            <p
              role={keyMessage.error ? 'alert' : 'status'}
              className={`text-sm ${keyMessage.error ? 'text-error' : 'text-tertiary'}`}
            >
              {keyMessage.text}
            </p>
          )}
        </div>
      </article>

      <article className="flex flex-col gap-5 rounded-2xl border border-outline-variant bg-surface-container-lowest p-6">
        <div className="flex items-start gap-3">
          <span
            className="material-symbols-outlined text-2xl text-primary"
            aria-hidden="true"
          >
            calendar_month
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-xl font-semibold text-on-surface">
              Días de lectura
            </h2>
            <p className="max-w-2xl text-sm text-on-surface-variant">
              La meta diaria solo reparte el tiempo restante entre estos días.
              Desactiva los que no leas y el plan se ajusta solo.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-outline-variant pt-4">
          {WEEKDAYS.map((weekday) => {
            const active = activeWeekdays.includes(weekday.day);
            const isLastActive = active && activeWeekdays.length === 1;

            return (
              <button
                key={weekday.day}
                type="button"
                aria-pressed={active}
                aria-label={weekday.name}
                title={
                  isLastActive
                    ? 'Debe quedar al menos un día de lectura'
                    : weekday.name
                }
                disabled={isLastActive}
                onClick={() => toggleWeekday(weekday.day)}
                className={`h-10 w-10 rounded-full text-sm font-semibold transition-colors duration-150 disabled:opacity-60 ${
                  active
                    ? 'bg-tertiary text-on-tertiary'
                    : 'border border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container'
                }`}
              >
                {weekday.label}
              </button>
            );
          })}

          <span className="ml-auto text-xs text-on-surface-variant">
            {activeWeekdays.length === 7
              ? 'Todos los días'
              : `${activeWeekdays.length} ${activeWeekdays.length === 1 ? 'día' : 'días'} por semana`}
          </span>
        </div>
      </article>

      <article className="flex flex-col gap-5 rounded-2xl border border-outline-variant bg-surface-container-lowest p-6">
        <div className="flex items-start gap-3">
          <span
            className="material-symbols-outlined text-2xl text-primary"
            aria-hidden="true"
          >
            center_focus_strong
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-xl font-semibold text-on-surface">
              Lectura sin distracciones
            </h2>
            <p className="max-w-2xl text-sm text-on-surface-variant">
              El modo enfoque oculta la navegación mientras lees y se activa
              desde el temporizador. Mientras está activo y la cuenta atrás
              corre, BookTime puede mantener la pantalla encendida.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-4">
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium text-on-surface">
              Mantener la pantalla encendida
            </span>
            <span className="text-xs text-on-surface-variant">
              {wakeLockSupported
                ? 'Se libera al pausar, terminar o salir del modo enfoque.'
                : 'No disponible en este navegador.'}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={wakeLockEnabled}
            aria-label="Mantener la pantalla encendida"
            disabled={!wakeLockSupported}
            onClick={() => setWakeLockEnabled(!wakeLockEnabled)}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition-colors duration-150 disabled:opacity-60 ${
              wakeLockSupported && wakeLockEnabled
                ? 'bg-secondary-container text-on-secondary-container'
                : 'border border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container'
            }`}
          >
            <span
              className="material-symbols-outlined text-base"
              aria-hidden="true"
            >
              {wakeLockSupported && wakeLockEnabled ? 'light_mode' : 'bedtime'}
            </span>
            <span>
              {!wakeLockSupported
                ? 'No disponible'
                : wakeLockEnabled
                  ? 'Activado'
                  : 'Desactivado'}
            </span>
          </button>
        </div>
      </article>
    </section>
  );
}
