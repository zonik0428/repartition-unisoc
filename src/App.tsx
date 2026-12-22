import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  FolderArchive,
  HardDriveDownload,
  Layers,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react';
import { DEFAULT_SCRIPT_CONFIG, type ScriptConfig } from './lib/unisocProtocol';
import {
  BUILD_BAT_FILENAME,
  generateBuildExeBat,
  generatePythonScript,
  SCRIPT_FILENAME,
} from './lib/pythonScriptTemplate';
import { ScriptStudioView } from './components/ScriptStudioView';
import { XmlInspectorView } from './components/XmlInspectorView';
import { HdlcInspectorView } from './components/HdlcInspectorView';
import { GuideView } from './components/GuideView';

type MainTab = 'reparticion' | 'flasheo' | 'avanzado';
type AdvancedSubTab = 'codigo' | 'xml' | 'hdlc' | 'guia';

const MAIN_TABS: { id: MainTab; label: string }[] = [
  { id: 'reparticion', label: 'Repartición' },
  { id: 'flasheo', label: 'Flasheo' },
  { id: 'avanzado', label: 'Ajustes avanzados' },
];

const ADV_TABS: { id: AdvancedSubTab; label: string }[] = [
  { id: 'codigo', label: 'Parámetros y código .py' },
  { id: 'xml', label: 'Inspector XML (p352)' },
  { id: 'hdlc', label: 'Tramas HDLC / CRC-16' },
  { id: 'guia', label: 'Guía técnica' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('reparticion');
  const [advTab, setAdvTab] = useState<AdvancedSubTab>('codigo');
  const [config, setConfig] = useState<ScriptConfig>(DEFAULT_SCRIPT_CONFIG);

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleDownloadScript = () => {
    downloadFile(generatePythonScript(config), SCRIPT_FILENAME, 'text/x-python;charset=utf-8');
  };

  const handleDownloadBat = () => {
    downloadFile(generateBuildExeBat(config), BUILD_BAT_FILENAME, 'application/bat;charset=utf-8');
  };

  const handleApplyAddresses = (fdl1?: string, fdl2?: string) => {
    setConfig((prev) => ({
      ...prev,
      fdl1Addr: fdl1 || prev.fdl1Addr,
      fdl2Addr: fdl2 || prev.fdl2Addr,
    }));
  };

  return (
    <div className="min-h-screen bg-[#0B0F14] text-[#E6EDF5] flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0B0F14]/95 backdrop-blur-sm border-b border-[#1E2735]">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('reparticion')}
            className="text-lg font-bold tracking-tight text-[#E6EDF5] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Moto G20 Tool
          </button>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium">
            {MAIN_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'text-[#E6EDF5]'
                    : 'text-[#8B98AB] hover:text-[#CBD5E1]'
                }`}
              >
                {tab.label}
                {activeTab === tab.id && (
                  <span className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-[#14B8A6]" />
                )}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={handleDownloadScript}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#0EA5A4] hover:bg-[#14B8A6] text-xs font-semibold text-[#061214] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Descargar .py
          </button>
        </div>

        {/* Mobile nav */}
        <div className="md:hidden border-t border-[#1E2735] px-4 py-2 flex items-center gap-1 overflow-x-auto">
          {MAIN_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#1B2432] text-[#E6EDF5]'
                  : 'text-[#8B98AB] hover:text-[#CBD5E1]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-6 py-10">
        {/* === CATEGORY 1: REPARTICIÓN (SIMPLE DEFAULT VIEW) === */}
        {activeTab === 'reparticion' && (
          <div className="space-y-10 max-w-4xl">
            <section className="space-y-3">
              <h1 className="text-3xl font-bold tracking-tight text-[#E6EDF5] [text-wrap:balance]">
                Repartición segura para Motorola Moto G20
              </h1>
              <p className="text-base text-[#9AA8BC] leading-relaxed max-w-2xl">
                Todo ya viene preconfigurado para tu modelo <span className="text-[#E6EDF5] font-medium">XT2128-1 (p352 · Android 11)</span>.
                No necesitas tocar direcciones ni checksums: solo descarga el programa, genera tu ejecutable <span className="font-mono text-[#CBD5E1]">.exe</span> y úsalo en 2 pasos.
              </p>
            </section>

            {/* Primary Download Cards */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-[#111720] border border-[#222C3B] rounded-lg p-6 flex flex-col justify-between gap-5">
                <div className="space-y-2.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#E6EDF5]">
                    <FileCode2 className="w-4 h-4 text-[#14B8A6]" />
                    1. Programa de escritorio
                  </div>
                  <p className="text-sm text-[#9AA8BC] leading-relaxed">
                    Incluye solo <span className="text-[#E6EDF5]">Repartición</span> y{' '}
                    <span className="text-[#E6EDF5]">Flasheo</span> a la vista, con{' '}
                    <span className="text-[#E6EDF5]">Ajustes avanzados</span> aparte. Omite{' '}
                    <span className="font-mono text-[#FBBF24]">0x96</span> y protege tu IMEI/NV.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadScript}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#0EA5A4] hover:bg-[#14B8A6] text-sm font-semibold text-[#061214] transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  Descargar {SCRIPT_FILENAME}
                </button>
              </div>

              <div className="bg-[#111720] border border-[#222C3B] rounded-lg p-6 flex flex-col justify-between gap-5">
                <div className="space-y-2.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#E6EDF5]">
                    <Terminal className="w-4 h-4 text-[#14B8A6]" />
                    2. Convertidor a .exe (Windows)
                  </div>
                  <p className="text-sm text-[#9AA8BC] leading-relaxed">
                    Pon ambos archivos en la misma carpeta y haz doble clic en este script. Instala PyInstaller y genera{' '}
                    <span className="font-mono text-[#E6EDF5]">MotoG20_Unisoc_Tool.exe</span> automáticamente.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadBat}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#1B2432] hover:bg-[#243043] border border-[#2A374B] text-sm font-medium text-[#E6EDF5] transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  Descargar {BUILD_BAT_FILENAME}
                </button>
              </div>
            </section>

            {/* Quick Summary of Preconfigured Values */}
            <section className="bg-[#111720] border border-[#222C3B] rounded-lg p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1E2735]">
                <h2 className="text-base font-semibold text-[#E6EDF5] inline-flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#4ADE80]" />
                  Cómo funciona y qué ya viene listo
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('avanzado')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#14B8A6] hover:text-[#2DD4BF] transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Ver ajustes avanzados
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm">
                <div className="space-y-1.5">
                  <div className="text-[#E6EDF5] font-medium">¿Por qué es un .py primero?</div>
                  <p className="text-xs text-[#9AA8BC] leading-relaxed">
                    El navegador no puede acceder al puerto USB <span className="font-mono">SPRD U2S Diag</span> de tu PC ni compilar binarios Windows. El <span className="font-mono">.bat</span> lo convierte en un <span className="font-mono">.exe</span> portable en tu computadora.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <div className="text-[#E6EDF5] font-medium">Datos p352 integrados</div>
                  <p className="text-xs text-[#9AA8BC] leading-relaxed">
                    FDL1 en <span className="font-mono text-[#CBD5E1]">{config.fdl1Addr}</span>, FDL2 en{' '}
                    <span className="font-mono text-[#CBD5E1]">{config.fdl2Addr}</span>, 70 particiones únicas (filtra <span className="font-mono">teecfg_a/b</span> duplicados) y omite <span className="font-mono">0x96</span>.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <div className="text-[#E6EDF5] font-medium">Sin necesidad de .pac</div>
                  <p className="text-xs text-[#9AA8BC] leading-relaxed">
                    La tabla <span className="font-mono text-[#CBD5E1]">p352</span> (70 particiones) ya va integrada. Solo pon <span className="font-mono">fdl1-sign.bin</span> y <span className="font-mono">fdl2-sign.bin</span> en la misma carpeta (o elígelos al pulsar <span className="text-[#E6EDF5]">Reparticionar ahora</span>).
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-[#1E2735] flex flex-wrap items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2.5 text-sm text-[#CBD5E1] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.enableNvBackup}
                    onChange={(e) => setConfig({ ...config, enableNvBackup: e.target.checked })}
                    className="accent-[#14B8A6] w-4 h-4 rounded"
                  />
                  <span>Incluir respaldo automático de IMEI / NV antes de reparticionar</span>
                </label>
                <span className="inline-flex items-center gap-1.5 text-xs text-[#4ADE80]">
                  <CheckCircle2 className="w-4 h-4" />
                  Bloqueo ERASE_FLASH (0x0A) activo
                </span>
              </div>
            </section>
          </div>
        )}

        {/* === CATEGORY 2: FLASHEO === */}
        {activeTab === 'flasheo' && (
          <div className="space-y-8 max-w-4xl">
            <section className="space-y-3">
              <h1 className="text-3xl font-bold tracking-tight text-[#E6EDF5] [text-wrap:balance]">
                Flasheo seguro de firmware
              </h1>
              <p className="text-base text-[#9AA8BC] leading-relaxed max-w-2xl">
                La segunda pestaña de tu ejecutable <span className="font-mono text-[#E6EDF5]">MotoG20_Unisoc_Tool.exe</span> está lista para cargar las imágenes del <span className="font-mono">.pac</span> o carpeta extraída y escribirlas con protección sobre IMEI y calibración.
              </p>
            </section>

            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-[#111720] border border-[#222C3B] rounded-lg p-6 space-y-3">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#E6EDF5]">
                  <Layers className="w-4 h-4 text-[#14B8A6]" />
                  Flasheo directo en tu .exe
                </div>
                <ul className="space-y-2 text-sm text-[#9AA8BC] leading-relaxed list-disc list-inside">
                  <li>Extrae e identifica imágenes del <span className="font-mono text-[#CBD5E1]">.pac</span> o carpeta local.</li>
                  <li>Usa escritura FDL2 por nombre de partición (<span className="font-mono text-[#CBD5E1]">UTF-16LE + tamaño LE</span>).</li>
                  <li>Omite automáticamente <span className="font-mono text-[#CBD5E1]">prodnv</span>, <span className="font-mono text-[#CBD5E1]">miscdata</span>, <span className="font-mono text-[#CBD5E1]">l_fixnv*</span> y <span className="font-mono text-[#CBD5E1]">l_runtimenv*</span>.</li>
                </ul>
              </div>

              <div className="bg-[#111720] border border-[#222C3B] rounded-lg p-6 space-y-3">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#E6EDF5]">
                  <HardDriveDownload className="w-4 h-4 text-[#4ADE80]" />
                  Flujo recomendado para tu caso
                </div>
                <ol className="space-y-2 text-sm text-[#9AA8BC] leading-relaxed list-decimal list-inside">
                  <li>Ejecuta primero la pestaña <span className="text-[#E6EDF5]">Repartición</span> para restaurar las 70 particiones originales.</li>
                  <li>Deja que el programa apague el Moto G20 (<span className="font-mono text-[#CBD5E1]">0x07</span>).</li>
                  <li>Flashea el firmware completo con <span className="text-[#E6EDF5]">Motorola Software Fix (RSA)</span> (o prueba imágenes sueltas desde la pestaña Flasheo del <span className="font-mono">.exe</span>).</li>
                </ol>
              </div>
            </section>

            <section className="bg-[#111720] border border-[#222C3B] rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="inline-flex items-center gap-3 text-sm text-[#CBD5E1]">
                <FolderArchive className="w-5 h-5 text-[#14B8A6] shrink-0" />
                <span>¿Aún no generas el ejecutable? Descarga el script Python y el compilador <span className="font-mono">.bat</span>.</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadScript}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#0EA5A4] hover:bg-[#14B8A6] text-xs font-semibold text-[#061214] transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar .py
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBat}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#1B2432] hover:bg-[#243043] border border-[#2A374B] text-xs font-medium text-[#E6EDF5] transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar .bat
                </button>
              </div>
            </section>
          </div>
        )}

        {/* === CATEGORY 3: AJUSTES AVANZADOS === */}
        {activeTab === 'avanzado' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#1E2735]">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#E6EDF5]">
                  Ajustes avanzados
                </h1>
                <p className="text-xs text-[#8B98AB] mt-1">
                  Opciones técnicas opcionales: direcciones FDL, checksums, inspección del XML p352 y tramas HDLC.
                </p>
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#111720] border border-[#222C3B] rounded-md overflow-x-auto">
                {ADV_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAdvTab(t.id)}
                    className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      advTab === t.id
                        ? 'bg-[#1E293B] text-[#E6EDF5]'
                        : 'text-[#8B98AB] hover:text-[#CBD5E1]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {advTab === 'codigo' && (
              <ScriptStudioView
                config={config}
                onChangeConfig={setConfig}
                onDownloadScript={handleDownloadScript}
              />
            )}

            {advTab === 'xml' && (
              <XmlInspectorView onApplyAddresses={handleApplyAddresses} />
            )}

            {advTab === 'hdlc' && <HdlcInspectorView />}

            {advTab === 'guia' && <GuideView />}
          </div>
        )}
      </main>

      <footer className="border-t border-[#1E2735] py-5">
        <div className="max-w-[1280px] mx-auto px-6 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E7D93]">
          <span>Moto G20 Tool · Perfil p352 (XT2128-1 · Android 11)</span>
          <span>Ejecución local en Windows · sin envío de datos</span>
        </div>
      </footer>
    </div>
  );
}
