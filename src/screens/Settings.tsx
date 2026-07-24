import { useEffect, useState } from 'react';
import { useStore } from '@/store/useStore';
import { Card, Pill } from '@/components/primitives';
import { Modal } from '@/components/Modal';
import { CONSTANTS, LAST_VERIFIED } from '@/lib/finance';
import { downloadJSON, entityCounts, estimateSizeMB, timestampedFilename } from '@/lib/sync/portable';
import { listBackups, getBackup } from '@/lib/db/database';
import { pickFinanceFileForOpen, readHandle } from '@/lib/sync/fileSystem';
import { toPence } from '@/lib/finance/money';
import { relativeTime } from '@/lib/format';
import type { ImportOutcome } from '@/store/useStore';
import type { Settings as SettingsType } from '@/types';

export default function Settings() {
  const { data, updateSettings, fsSupported, hasFileHandle, connectFile } = useStore();
  const s = data!.settings;
  const set = <K extends keyof SettingsType>(k: K, v: SettingsType[K]) => void updateSettings({ [k]: v } as Partial<SettingsType>);

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Settings</h1>

      <Card title="Sync & backup">
        <SyncPanel fsSupported={fsSupported} hasFileHandle={hasFileHandle} connectFile={connectFile} />
      </Card>

      <Card title="Profile & salary">
        <div className="grid sm:grid-cols-2 gap-3">
          <Text label="Job title" value={s.jobTitle} onChange={(v) => set('jobTitle', v)} />
          <Text label="Employer" value={s.employer} onChange={(v) => set('employer', v)} />
          <NumField label="Gross annual salary (£)" value={s.grossAnnualSalary / 100} onChange={(v) => set('grossAnnualSalary', toPence(v))} />
          <NumField label="Payday (day of month)" value={s.payday} onChange={(v) => set('payday', Math.round(v))} />
          <label className="block"><span className="text-xs text-dim">Date of birth</span><input type="date" className="field mt-1" value={s.dateOfBirth} onChange={(e) => set('dateOfBirth', e.target.value)} /></label>
          <Select label="Tax region" value={s.region} options={[['EnglandWalesNI', 'England/Wales/NI'], ['Scotland', 'Scotland']]} onChange={(v) => set('region', v as SettingsType['region'])} />
          <Select label="Pension scheme" value={s.pensionScheme} options={[['NetPay', 'Net pay'], ['ReliefAtSource', 'Relief at source'], ['SalarySacrifice', 'Salary sacrifice'], ['None', 'None']]} onChange={(v) => set('pensionScheme', v as SettingsType['pensionScheme'])} />
          <Select label="Student loan" value={s.studentLoanPlan} options={[['None', 'None'], ['Plan1', 'Plan 1'], ['Plan2', 'Plan 2'], ['Plan4', 'Plan 4'], ['Plan5', 'Plan 5'], ['Postgrad', 'Postgrad']]} onChange={(v) => set('studentLoanPlan', v as SettingsType['studentLoanPlan'])} />
          <NumField label="Employee pension %" value={s.employeeContributionPct * 100} onChange={(v) => set('employeeContributionPct', v / 100)} />
          <NumField label="Employer pension %" value={s.employerContributionPct * 100} onChange={(v) => set('employerContributionPct', v / 100)} />
        </div>
      </Card>

      <Card title="Planning assumptions">
        <div className="grid sm:grid-cols-3 gap-3">
          <NumField label="Inflation %" value={s.assumedInflationPct} onChange={(v) => set('assumedInflationPct', v)} />
          <NumField label="Safe withdrawal rate %" value={s.safeWithdrawalRatePct} onChange={(v) => set('safeWithdrawalRatePct', v)} />
          <NumField label="Target FIRE age" value={s.targetFireAge} onChange={(v) => set('targetFireAge', Math.round(v))} />
          <NumField label="Pension access age" value={s.pensionAccessAge} onChange={(v) => set('pensionAccessAge', Math.round(v))} />
          <NumField label="State pension age" value={s.statePensionAge} onChange={(v) => set('statePensionAge', Math.round(v))} />
          <NumField label="Emergency buffer (£)" value={s.emergencyBuffer / 100} onChange={(v) => set('emergencyBuffer', toPence(v))} />
        </div>
        <label className="flex items-center gap-2 text-sm mt-3">
          <input type="checkbox" checked={s.useAnnouncedSavingsTaxRates} onChange={(e) => set('useAnnouncedSavingsTaxRates', e.target.checked)} />
          Use announced savings-tax rates (22/42/47) — <span className="text-discretionary">verify effective date against GOV.UK</span>
        </label>
      </Card>

      <Card title="Financial constants" right={<Pill>verified {LAST_VERIFIED}</Pill>}>
        <p className="text-sm text-dim mb-2">These 2026/27 figures drive every calculation and must be reviewed each April. Sourced from HMRC/GOV.UK.</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-sm num">
          <Const label="Personal allowance" value={`£${(CONSTANTS.personalAllowance / 100).toLocaleString()}`} />
          <Const label="Higher rate from" value="£50,270" />
          <Const label="Additional rate from" value="£125,140" />
          <Const label="ISA allowance" value={`£${(CONSTANTS.isaAllowance / 100).toLocaleString()}`} />
          <Const label="Pension AA" value={`£${(CONSTANTS.pensionAnnualAllowance / 100).toLocaleString()}`} />
          <Const label="Base rate" value={`${CONSTANTS.baseRate}%`} />
          <Const label="CPI" value={`${CONSTANTS.cpiInflationPct}%`} />
          <Const label="Best easy-access" value={`${CONSTANTS.bestEasyAccessRatePct}%`} />
        </div>
      </Card>

      <Card title="Data">
        <DataPanel />
      </Card>
    </div>
  );
}

function SyncPanel({ fsSupported, hasFileHandle, connectFile }: { fsSupported: boolean; hasFileHandle: boolean; connectFile: () => Promise<boolean> }) {
  const { data, deviceId, exportText, markExported, prepareImport, applyImport } = useStore();
  const [passphrase, setPassphrase] = useState('');
  const [pendingImport, setPendingImport] = useState<ImportOutcome | null>(null);
  const counts = entityCounts(data!);

  async function doExport() {
    const text = await exportText(data!.settings.encryptionEnabled ? passphrase : undefined);
    const sizeMB = estimateSizeMB(text);
    if (sizeMB > 5) alert(`Warning: export is ${sizeMB.toFixed(1)} MB (over 5 MB). Receipt photos inflate the file.`);
    downloadJSON(timestampedFilename(), text);
    await markExported();
  }

  async function handleFile(file: File) {
    const text = await file.text();
    const outcome = await prepareImport(text, passphrase || undefined);
    if (outcome.status === 'imported' && outcome.parsed) {
      await applyImport(outcome.parsed);
      alert('Imported successfully.');
    } else {
      setPendingImport(outcome);
    }
  }

  async function importFromHandle() {
    const h = await pickFinanceFileForOpen();
    if (!h) return;
    const text = await readHandle(h);
    const outcome = await prepareImport(text, passphrase || undefined);
    if (outcome.status === 'imported' && outcome.parsed) await applyImport(outcome.parsed);
    else setPendingImport(outcome);
  }

  return (
    <div className="space-y-3">
      <div className="text-sm text-dim">
        Device ID <span className="num">{deviceId.slice(0, 8)}</span> · revision <span className="num">{data!.revision}</span> · {Object.values(counts).reduce((a, b) => a + b, 0)} records
      </div>

      {fsSupported ? (
        <div className="card card-elev2 p-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium text-sm">Desktop auto-save</div>
              <div className="text-xs text-faint">{hasFileHandle ? 'Connected — every change writes to your file within 2s.' : 'Pick finance.json in your OneDrive folder once.'}</div>
            </div>
            <button className="btn btn-primary" onClick={() => void connectFile()}>{hasFileHandle ? 'Reconnect' : 'Connect file'}</button>
          </div>
        </div>
      ) : (
        <p className="text-xs text-discretionary">File System Access isn't available here (e.g. iOS Safari). Use Export/Import below and save into the OneDrive app via the share sheet.</p>
      )}

      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={doExport}>Export to Files</button>
        <label className="btn cursor-pointer">Import from Files
          <input type="file" accept=".json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); }} />
        </label>
        {fsSupported && <button className="btn" onClick={importFromHandle}>Import from picker</button>}
      </div>

      {data!.settings.encryptionEnabled && (
        <label className="block"><span className="text-xs text-dim">Passphrase (for encrypted export/import)</span><input type="password" className="field mt-1" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} /></label>
      )}

      {pendingImport && <ImportDialog outcome={pendingImport} onClose={() => setPendingImport(null)} />}
    </div>
  );
}

function ImportDialog({ outcome, onClose }: { outcome: ImportOutcome; onClose: () => void }) {
  const { applyImport, exportText } = useStore();

  if (outcome.status === 'invalid' || outcome.status === 'error') {
    return <Modal title="Import failed" onClose={onClose} footer={<button className="btn" onClick={onClose}>Close</button>}>
      <p className="text-sm text-essential">{outcome.message ?? 'The file could not be validated.'}</p>
      {outcome.errors && <ul className="text-xs text-dim mt-2 list-disc pl-4">{outcome.errors.slice(0, 8).map((e, i) => <li key={i}>{e}</li>)}</ul>}
    </Modal>;
  }
  if (outcome.status === 'needs-passphrase') {
    return <Modal title="Encrypted file" onClose={onClose} footer={<button className="btn" onClick={onClose}>Close</button>}><p className="text-sm">This file is encrypted. Enter the passphrase in Settings and import again.</p></Modal>;
  }

  const r = outcome.report!;
  return (
    <Modal title="⚠️ Conflict — you could overwrite newer data" onClose={onClose} wide
      footer={
        <>
          <button className="btn mr-auto" onClick={async () => { const t = await exportText(); downloadJSON(timestampedFilename('finance-local-backup'), t); }}>Back up local first</button>
          <button className="btn" onClick={onClose}>Keep local</button>
          <button className="btn btn-danger" onClick={async () => { await applyImport(outcome.parsed!); onClose(); }}>Take incoming</button>
        </>
      }
    >
      <p className="text-sm text-essential mb-3">{r.reason}</p>
      <div className="grid grid-cols-2 gap-3 text-sm mb-3">
        <div className="card card-elev2 p-3">
          <div className="font-medium">Local (this device)</div>
          <div className="text-xs num text-dim mt-1">rev {r.local.revision}</div>
          <div className="text-xs num text-dim">{r.local.lastModifiedISO ? relativeTime(r.local.lastModifiedISO) : '—'}</div>
          <div className="text-[0.65rem] num text-faint mt-1">{r.local.deviceId.slice(0, 8)}</div>
        </div>
        <div className="card card-elev2 p-3">
          <div className="font-medium">Incoming file</div>
          <div className="text-xs num text-dim mt-1">rev {r.incoming.revision}</div>
          <div className="text-xs num text-dim">{relativeTime(r.incoming.lastModifiedISO)}</div>
          <div className="text-[0.65rem] num text-faint mt-1">{r.incoming.deviceId.slice(0, 8)} {r.sameDevice && '(same device)'}</div>
        </div>
      </div>
      <table className="w-full text-sm num">
        <thead><tr className="text-faint text-xs text-left"><th className="pb-1">Entity</th><th className="pb-1 text-right">Local</th><th className="pb-1 text-right">Incoming</th><th className="pb-1 text-right">Δ</th></tr></thead>
        <tbody className="divide-border">
          {r.diff.filter((d) => d.local || d.incoming).map((d) => (
            <tr key={d.entity}><td className="py-1">{d.entity}</td><td className="py-1 text-right">{d.local}</td><td className="py-1 text-right">{d.incoming}</td><td className="py-1 text-right" style={{ color: d.delta < 0 ? '#e5484d' : d.delta > 0 ? '#2fb67c' : 'var(--text-faint)' }}>{d.delta > 0 ? '+' : ''}{d.delta}</td></tr>
          ))}
        </tbody>
      </table>
    </Modal>
  );
}

function DataPanel() {
  const { data, updateSettings, reseed } = useStore();
  const [backups, setBackups] = useState<{ id: number; takenAt: string }[]>([]);
  const [confirmWipe, setConfirmWipe] = useState(false);

  useEffect(() => { void listBackups().then(setBackups); }, [data!.revision]);

  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={data!.settings.encryptionEnabled} onChange={(e) => void updateSettings({ encryptionEnabled: e.target.checked })} />
        Encrypt exported JSON (AES-GCM)
      </label>
      {data!.settings.encryptionEnabled && <p className="text-xs text-essential">If you lose the passphrase, the data is gone permanently. There is no recovery.</p>}

      <div>
        <div className="text-sm font-medium mb-1">Auto-backups ({backups.length}/10)</div>
        <div className="space-y-1 max-h-40 overflow-y-auto">
          {backups.map((b) => (
            <div key={b.id} className="flex items-center justify-between text-xs card card-elev2 px-3 py-1.5">
              <span className="num text-dim">{relativeTime(b.takenAt)}</span>
              <button className="text-savings" onClick={async () => { const d = await getBackup(b.id); if (d && confirm('Restore this backup? Current data will be replaced.')) { await useStore.getState().applyImport(d); } }}>restore</button>
            </div>
          ))}
          {backups.length === 0 && <p className="text-xs text-faint">No auto-backups yet — they accumulate as you make changes.</p>}
        </div>
      </div>

      <div className="flex gap-2 pt-2">
        <button className="btn" onClick={() => { if (confirm('Replace all data with fresh seed data?')) void reseed(); }}>Reset to seed data</button>
        <button className="btn btn-danger" onClick={() => setConfirmWipe(true)}>Clear all data</button>
      </div>

      {confirmWipe && (
        <Modal title="Clear all data?" onClose={() => setConfirmWipe(false)} footer={<><button className="btn" onClick={() => setConfirmWipe(false)}>Cancel</button><button className="btn btn-danger" onClick={async () => { const { wipeAllData } = await import('@/lib/db/database'); await wipeAllData(); location.reload(); }}>Erase everything</button></>}>
          <p className="text-sm">This permanently deletes every account, transaction and snapshot on this device. Export a backup first if you're not sure.</p>
        </Modal>
      )}
    </div>
  );
}

function Text({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <label className="block"><span className="text-xs text-dim">{label}</span><input className="field mt-1" value={value} onChange={(e) => onChange(e.target.value)} /></label>;
}
function NumField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return <label className="block"><span className="text-xs text-dim">{label}</span><input className="field num mt-1" inputMode="decimal" defaultValue={value} onChange={(e) => onChange(Number(e.target.value) || 0)} /></label>;
}
function Select({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return <label className="block"><span className="text-xs text-dim">{label}</span><select className="field mt-1" value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>;
}
function Const({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between"><span className="text-dim">{label}</span><span>{value}</span></div>;
}
