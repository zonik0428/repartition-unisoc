const ERROR_CODES = [
  { hex: '0x80', name: 'BSL_REP_ACK', note: 'Comando aceptado correctamente por el BootROM / FDL.' },
  { hex: '0x81', name: 'BSL_REP_VER', note: 'Respuesta al handshake 0x7E con la cadena de versión.' },
  { hex: '0x82', name: 'BSL_REP_INVALID_CMD', note: 'Comando no válido en la fase actual (ej. enviar 0x0B antes de FDL2).' },
  { hex: '0x83', name: 'BSL_REP_UNKNOW_CMD', note: 'FDL2 no reconoce el comando (suele ocurrir al enviar 0x96 en FDL2 Motorola).' },
  { hex: '0x89', name: 'BSL_REP_DOWN_DEST_ERROR', note: 'Dirección de carga SRAM/DRAM incorrecta para FDL1 o FDL2.' },
  { hex: '0x8A', name: 'BSL_REP_DOWN_SIZE_ERROR', note: 'Tamaño declarado en START_DATA no coincide con los bloques recibidos.' },
  { hex: '0xA0', name: 'BSL_ERROR_CHECKSUM', note: 'Fallo de verificación CRC-16/XMODEM o checksum Spreadtrum 16-bit.' },
  { hex: '0xAA', name: 'BSL_REP_SEC_VERIFY_ERROR', note: 'Firma digital rechazada: el FDL no corresponde a la variante Moto G20.' },
];

export function GuideView() {
  return (
    <div className="max-w-4xl space-y-10">
      <section className="space-y-4">
        <h2 className="text-xl font-semibold text-[#E6EDF5]">
          01. Cómo verificar las direcciones de FDL1 y FDL2 en el XML del .pac
        </h2>
        <p className="text-sm text-[#A9B7CA] leading-relaxed">
          Al descomprimir el paquete oficial <span className="font-mono text-[#E6EDF5]">.pac</span> del
          Motorola Moto G20 (con ResearchDownload, <span className="font-mono text-[#E6EDF5]">pacextractor</span> o
          7-Zip según el contenedor), encontrarás un archivo <span className="font-mono text-[#E6EDF5]">.xml</span> de
          configuración de plataforma (<span className="font-mono text-[#E6EDF5]">ums512_1h10_Natv.xml</span> o similar).
          Abre ese archivo en un editor de texto y busca las entradas <span className="font-mono text-[#E6EDF5]">&lt;File&gt;</span> cuyo{' '}
          <span className="font-mono text-[#E6EDF5]">&lt;ID&gt;</span> sea <span className="font-mono text-[#E6EDF5]">FDL</span> (FDL1) y{' '}
          <span className="font-mono text-[#E6EDF5]">FDL2</span>:
        </p>

        <pre className="p-4 rounded-lg bg-[#0D1219] border border-[#222C3B] text-xs font-mono leading-relaxed text-[#DCE5F2] overflow-x-auto">{`<File>
  <ID>FDL</ID>
  <IDAlias>FDL1</IDAlias>
  <Block>
    <Base>0x00005500</Base>  <!-- Dirección real p352 / XT2128-1 para fdl1-sign.bin -->
  </Block>
</File>

<File>
  <ID>FDL2</ID>
  <IDAlias>FDL2</IDAlias>
  <Block>
    <Base>0x9EFFFE00</Base>  <!-- Dirección real p352 / XT2128-1 para fdl2-sign.bin -->
  </Block>
</File>`}</pre>

        <p className="text-sm text-[#A9B7CA] leading-relaxed">
          En el XML real <span className="font-mono text-[#E6EDF5]">p352</span> del Moto G20{' '}
          <span className="font-mono text-[#E6EDF5]">XT2128-1</span> (Android 11), la dirección de FDL1 es{' '}
          <span className="font-mono text-[#E6EDF5]">0x00005500</span> (no <span className="font-mono text-[#8B98AB]">0x00005000</span>) y
          la de FDL2 es <span className="font-mono text-[#E6EDF5]">0x9EFFFE00</span>. Además, Motorola incluye duplicadas las etiquetas{' '}
          <span className="font-mono text-[#FBBF24]">teecfg_a</span> y <span className="font-mono text-[#FBBF24]">teecfg_b</span> dentro de{' '}
          <span className="font-mono text-[#E6EDF5]">&lt;Partitions&gt;</span> (72 etiquetas para 70 particiones únicas); el script activa la
          deduplicación automática por defecto para evitar errores en GPT al enviar <span className="font-mono text-[#E6EDF5]">0x0B</span>.
        </p>
      </section>

      <section className="space-y-4 pt-6 border-t border-[#222C3B]">
        <h2 className="text-xl font-semibold text-[#E6EDF5]">
          02. Por qué se omite Send96PacConf (0x96)
        </h2>
        <p className="text-sm text-[#A9B7CA] leading-relaxed">
          Algunas herramientas genéricas envían el comando propietario <span className="font-mono text-[#FBBF24]">0x96</span>{' '}
          (<span className="font-mono text-[#E6EDF5]">Send96PacConf</span>) entre la ejecución de FDL2 y la escritura de la tabla de particiones.
          El FDL2 firmado por Motorola para el Moto G20 no espera esa negociación y responde con error de comando o incompatibilidad,
          abortando el flujo antes de reparticionar. Este script salta directamente de la conexión con FDL2 a{' '}
          <span className="font-mono text-[#E6EDF5]">BSL_CMD_REPARTITION (0x0B)</span> y concluye con{' '}
          <span className="font-mono text-[#E6EDF5]">BSL_CMD_POWER_OFF (0x07)</span>.
        </p>
      </section>

      <section className="space-y-4 pt-6 border-t border-[#222C3B]">
        <h2 className="text-xl font-semibold text-[#E6EDF5]">
          03. Protección de IMEI, calibración y paso a Motorola Software Fix (RSA)
        </h2>
        <ol className="space-y-2.5 text-sm text-[#A9B7CA] list-decimal list-inside leading-relaxed">
          <li>
            El script bloquea en bajo nivel cualquier intento de enviar{' '}
            <span className="font-mono text-[#F87171]">BSL_CMD_ERASE_FLASH (0x0A)</span> y marca en la vista previa las particiones
            críticas: <span className="font-mono text-[#E6EDF5]">NV_W</span>, <span className="font-mono text-[#E6EDF5]">ProdNV</span>,{' '}
            <span className="font-mono text-[#E6EDF5]">fixnv1</span>, <span className="font-mono text-[#E6EDF5]">fixnv2</span>,{' '}
            <span className="font-mono text-[#E6EDF5]">runtimenv1</span>, <span className="font-mono text-[#E6EDF5]">runtimenv2</span> y{' '}
            <span className="font-mono text-[#E6EDF5]">miscdata</span>.
          </li>
          <li>
            Si alguna partición crítica aparece con tamaño <span className="font-mono text-[#E6EDF5]">0</span> en el XML, el modo estricto
            detiene el envío antes de abrir el puerto serial.
          </li>
          <li>
            Tras recibir el <span className="font-mono text-[#4ADE80]">ACK (0x80)</span> de repartición y ejecutarse{' '}
            <span className="font-mono text-[#E6EDF5]">BSL_CMD_POWER_OFF (0x07)</span>, desconecta el cable USB, espera unos segundos y
            conecta el Moto G20 en modo Fastboot/Rescate para flashear el firmware íntegro con Motorola Software Fix (RSA).
          </li>
          <li>
            Respecto al checksum: BootROM/FDL1 utilizan <span className="font-mono text-[#E6EDF5]">crc16_xmodem</span> (polinomio{' '}
            <span className="font-mono text-[#E6EDF5]">0x1021</span>, semilla <span className="font-mono text-[#E6EDF5]">0x0000</span>).
            En FDL2 puedes alternar entre <span className="font-mono text-[#E6EDF5]">sprd_checksum</span> (aditivo de 16 bits, habitual en
            FDL2) y <span className="font-mono text-[#E6EDF5]">crc16_xmodem</span> si el binario de tu firmware lo exige.
          </li>
        </ol>
      </section>

      <section className="space-y-3 pt-6 border-t border-[#222C3B]">
        <h2 className="text-xl font-semibold text-[#E6EDF5]">
          04. Códigos de respuesta y error hexadecimales más frecuentes
        </h2>
        <div className="border border-[#222C3B] rounded-lg overflow-hidden bg-[#0D1219]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#111720] text-[#8B98AB] border-b border-[#222C3B]">
              <tr>
                <th className="py-2.5 px-4 font-medium w-20">Hex</th>
                <th className="py-2.5 px-4 font-medium w-56">Identificador</th>
                <th className="py-2.5 px-4 font-medium">Diagnóstico</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#18212E]">
              {ERROR_CODES.map((row) => (
                <tr key={row.hex} className="hover:bg-[#141C27] transition-colors">
                  <td className="py-2.5 px-4 font-mono text-[#E6EDF5]">{row.hex}</td>
                  <td className="py-2.5 px-4 font-mono text-[#CBD5E1]">{row.name}</td>
                  <td className="py-2.5 px-4 text-[#9AA8BC]">{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
