"use client";

import { useMemo, useState } from "react";
import { Address } from "@scaffold-ui/components";
import { type Hex, keccak256, zeroHash } from "viem";
import { useAccount } from "wagmi";
import { CheckBadgeIcon, DocumentArrowUpIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import {
  useScaffoldEventHistory,
  useScaffoldReadContract,
  useScaffoldWriteContract,
  useTargetNetwork,
} from "~~/hooks/scaffold-eth";
import { getParsedError, notification } from "~~/utils/scaffold-eth";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const isBytes32 = (value: string): value is Hex => /^0x[0-9a-fA-F]{64}$/.test(value);

type HistoryItem = {
  kind: "registered" | "revoked";
  hash: Hex;
  issuer: `0x${string}`;
  timestamp?: bigint;
  blockNumber?: bigint;
  logIndex?: number;
  transactionHash?: Hex;
};

async function hashPdf(file: File): Promise<Hex> {
  if (!file.name.toLowerCase().endsWith(".pdf") || (file.type && file.type !== "application/pdf")) {
    throw new Error("Выберите PDF-файл.");
  }
  if (file.size === 0) throw new Error("Файл пуст.");
  if (file.size > MAX_FILE_SIZE) throw new Error("Размер файла не должен превышать 10 МБ.");

  return keccak256(new Uint8Array(await file.arrayBuffer()));
}

const shortHash = (hash: string) => `${hash.slice(0, 10)}…${hash.slice(-8)}`;

export default function Home() {
  const { address, chain } = useAccount();
  const { targetNetwork } = useTargetNetwork();

  const { data: owner } = useScaffoldReadContract({ contractName: "BlockCert", functionName: "owner" });
  const isIssuer = Boolean(address && owner && address.toLowerCase() === owner.toLowerCase());
  const isCorrectNetwork = chain?.id === targetNetwork.id;

  const [registrationFile, setRegistrationFile] = useState<{ name: string; hash: Hex }>();
  const [registrationError, setRegistrationError] = useState("");
  const [lastTransaction, setLastTransaction] = useState<{ action: string; hash: Hex; tx: Hex }>();

  const [verificationInput, setVerificationInput] = useState("");
  const [verificationFileName, setVerificationFileName] = useState("");
  const [lookupHash, setLookupHash] = useState<Hex>(zeroHash);
  const [hasLookup, setHasLookup] = useState(false);
  const [verificationError, setVerificationError] = useState("");

  const [revokeInput, setRevokeInput] = useState("");
  const [revokeError, setRevokeError] = useState("");

  const { writeContractAsync: registerCertificate, isMining: isRegistering } = useScaffoldWriteContract({
    contractName: "BlockCert",
  });
  const { writeContractAsync: revokeCertificate, isMining: isRevoking } = useScaffoldWriteContract({
    contractName: "BlockCert",
  });

  const { data: certificate, isLoading: isLookingUp } = useScaffoldReadContract({
    contractName: "BlockCert",
    functionName: "getCertificate",
    args: [lookupHash],
    query: { enabled: hasLookup },
    watch: true,
  });

  const { data: registrations, isLoading: isLoadingRegistrations } = useScaffoldEventHistory({
    contractName: "BlockCert",
    eventName: "CertificateRegistered",
    watch: true,
    blockData: true,
  });
  const { data: revocations, isLoading: isLoadingRevocations } = useScaffoldEventHistory({
    contractName: "BlockCert",
    eventName: "CertificateRevoked",
    watch: true,
    blockData: true,
  });

  const history = useMemo(() => {
    const registered: HistoryItem[] = (registrations ?? []).map(event => ({
      kind: "registered",
      hash: event.args.certificateHash as Hex,
      issuer: event.args.issuer as `0x${string}`,
      timestamp: event.blockData?.timestamp ?? event.args.issuedAt,
      blockNumber: event.blockNumber,
      logIndex: event.logIndex,
      transactionHash: event.transactionHash,
    }));
    const revoked: HistoryItem[] = (revocations ?? []).map(event => ({
      kind: "revoked",
      hash: event.args.certificateHash as Hex,
      issuer: event.args.issuer as `0x${string}`,
      timestamp: event.blockData?.timestamp,
      blockNumber: event.blockNumber,
      logIndex: event.logIndex,
      transactionHash: event.transactionHash,
    }));

    return [...registered, ...revoked].sort((a, b) => {
      const byBlock = Number(b.blockNumber ?? 0n) - Number(a.blockNumber ?? 0n);
      return byBlock || (b.logIndex ?? 0) - (a.logIndex ?? 0);
    });
  }, [registrations, revocations]);

  async function handleRegistrationFile(file?: File) {
    setRegistrationError("");
    setRegistrationFile(undefined);
    if (!file) return;

    try {
      const hash = await hashPdf(file);
      setRegistrationFile({ name: file.name, hash });
    } catch (error) {
      setRegistrationError(error instanceof Error ? error.message : "Не удалось прочитать файл.");
    }
  }

  async function handleVerificationFile(file?: File) {
    setVerificationError("");
    setVerificationFileName("");
    if (!file) return;

    try {
      const hash = await hashPdf(file);
      setVerificationFileName(file.name);
      setVerificationInput(hash);
    } catch (error) {
      setVerificationError(error instanceof Error ? error.message : "Не удалось прочитать файл.");
    }
  }

  async function handleRegister() {
    setRegistrationError("");
    if (!address) return setRegistrationError("Сначала подключите кошелёк эмитента.");
    if (!isCorrectNetwork) return setRegistrationError(`Переключите кошелёк на сеть ${targetNetwork.name}.`);
    if (!isIssuer)
      return setRegistrationError("Этот адрес не является владельцем контракта и не может выдавать сертификаты.");
    if (!registrationFile || !isBytes32(registrationFile.hash)) {
      return setRegistrationError("Сначала выберите корректный PDF-файл.");
    }

    try {
      const tx = await registerCertificate({ functionName: "registerCertificate", args: [registrationFile.hash] });
      if (!tx) return;
      setLastTransaction({ action: "Регистрация сертификата", hash: registrationFile.hash, tx });
      notification.success("Сертификат зарегистрирован в локальной сети.");
    } catch (error) {
      const message = getParsedError(error);
      setRegistrationError(message);
      notification.error(message);
    }
  }

  async function handleVerify() {
    setVerificationError("");
    const candidate = verificationInput.trim();
    if (!isBytes32(candidate)) {
      setVerificationError("Введите хеш формата bytes32 или загрузите PDF.");
      return;
    }

    setLookupHash(candidate);
    setHasLookup(true);
  }

  async function handleRevoke() {
    setRevokeError("");
    const hash = revokeInput.trim();
    if (!address) return setRevokeError("Подключите кошелёк эмитента.");
    if (!isCorrectNetwork) return setRevokeError(`Переключите кошелёк на сеть ${targetNetwork.name}.`);
    if (!isIssuer) return setRevokeError("Только владелец контракта может отзывать сертификаты.");
    if (!isBytes32(hash)) return setRevokeError("Введите хеш формата bytes32.");

    try {
      const tx = await revokeCertificate({ functionName: "revokeCertificate", args: [hash] });
      if (!tx) return;
      setLastTransaction({ action: "Отзыв сертификата", hash, tx });
      notification.success("Сертификат отозван.");
      setLookupHash(hash);
      setHasLookup(true);
    } catch (error) {
      const message = getParsedError(error);
      setRevokeError(message);
      notification.error(message);
    }
  }

  const resultExists = certificate?.[2];
  const resultRevoked = certificate?.[3];
  const resultStatus =
    !hasLookup || isLookingUp ? "" : resultExists ? (resultRevoked ? "REVOKED" : "VALID") : "NOT FOUND";
  const historyLoading = isLoadingRegistrations || isLoadingRevocations;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-700 via-indigo-700 to-violet-800 px-6 py-10 text-white shadow-xl sm:px-10 lg:py-14">
        <div className="absolute -right-10 -top-20 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
        <div className="relative z-10 max-w-3xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-sm">
            <ShieldCheckIcon className="h-4 w-4" />
            Реестр подлинности документов
          </div>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">BlockCert</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-blue-50 sm:text-lg">
            Регистрируйте цифровой отпечаток сертификата в блокчейне и проверяйте документ без загрузки файла на сервер.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3 text-sm text-blue-50">
            <span className="badge border-white/20 bg-white/10 text-white">Сеть: {targetNetwork.name}</span>
            <span className="badge border-white/20 bg-white/10 text-white">Chain ID {targetNetwork.id}</span>
            <span className={`badge ${isIssuer ? "badge-success" : "border-white/20 bg-white/10 text-white"}`}>
              {address ? (isIssuer ? "Вы эмитент" : "Режим проверки") : "Кошелёк не подключён"}
            </span>
          </div>
        </div>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="card border border-base-300 bg-base-100 shadow-sm">
          <div className="card-body gap-4">
            <div className="flex items-start gap-3">
              <div className="rounded-2xl bg-primary/15 p-3 text-primary">
                <DocumentArrowUpIcon className="h-6 w-6" />
              </div>
              <div>
                <h2 className="card-title">Регистрация сертификата</h2>
                <p className="text-sm opacity-70">Доступна владельцу контракта после подключения кошелька.</p>
              </div>
            </div>

            <label className="form-control w-full">
              <span className="label-text mb-2 font-medium">PDF-файл, до 10 МБ</span>
              <input
                className="file-input file-input-bordered w-full"
                type="file"
                accept=".pdf,application/pdf"
                onChange={event => void handleRegistrationFile(event.target.files?.[0])}
              />
            </label>
            {registrationFile && (
              <div className="rounded-xl bg-base-200 p-3 text-sm">
                <p className="font-medium">{registrationFile.name}</p>
                <p className="mt-1 break-all font-mono text-xs opacity-70">{registrationFile.hash}</p>
              </div>
            )}
            <p className="text-xs opacity-60">Файл читается в браузере. В сеть передаётся только его Keccak-256 хеш.</p>
            {registrationError && <p className="alert alert-error py-2 text-sm">{registrationError}</p>}
            <button
              className="btn btn-primary w-full sm:w-auto"
              onClick={handleRegister}
              disabled={isRegistering || !registrationFile || !address || !isIssuer || !isCorrectNetwork}
            >
              {isRegistering ? (
                <>
                  <span className="loading loading-spinner loading-sm" /> Ожидание MetaMask…
                </>
              ) : (
                "Зарегистрировать сертификат"
              )}
            </button>
            {address && !isIssuer && (
              <p className="text-xs text-warning">Текущий адрес не совпадает с владельцем контракта.</p>
            )}
            {!isCorrectNetwork && address && (
              <p className="text-xs text-warning">
                Выберите сеть {targetNetwork.name} (Chain ID {targetNetwork.id}).
              </p>
            )}
            {lastTransaction && lastTransaction.action === "Регистрация сертификата" && (
              <div className="rounded-xl border border-success/30 bg-success/10 p-3 text-sm">
                <p className="font-semibold text-success">Регистрация завершена</p>
                <p className="mt-1 break-all font-mono text-xs">Хеш: {lastTransaction.hash}</p>
                <p className="mt-1 break-all font-mono text-xs">Транзакция: {lastTransaction.tx}</p>
              </div>
            )}
          </div>
        </section>

        <section className="card border border-base-300 bg-base-100 shadow-sm">
          <div className="card-body gap-4">
            <div className="flex items-start gap-3">
              <div className="rounded-2xl bg-secondary/60 p-3 text-secondary-content">
                <CheckBadgeIcon className="h-6 w-6" />
              </div>
              <div>
                <h2 className="card-title">Проверка подлинности</h2>
                <p className="text-sm opacity-70">Проверяйте документ или вставьте bytes32 хеш. Кошелёк не нужен.</p>
              </div>
            </div>

            <label className="form-control w-full">
              <span className="label-text mb-2 font-medium">Загрузить PDF</span>
              <input
                className="file-input file-input-bordered w-full"
                type="file"
                accept=".pdf,application/pdf"
                onChange={event => void handleVerificationFile(event.target.files?.[0])}
              />
            </label>
            {verificationFileName && <p className="text-xs opacity-60">Хеш рассчитан для {verificationFileName}.</p>}
            <label className="form-control w-full">
              <span className="label-text mb-2 font-medium">Или вставьте хеш сертификата</span>
              <input
                className="input input-bordered w-full font-mono text-sm"
                placeholder="0x… (64 hex-символа)"
                value={verificationInput}
                onChange={event => setVerificationInput(event.target.value)}
              />
            </label>
            {verificationError && <p className="alert alert-error py-2 text-sm">{verificationError}</p>}
            <button className="btn btn-secondary w-full sm:w-auto" onClick={handleVerify} disabled={isLookingUp}>
              {isLookingUp ? (
                <>
                  <span className="loading loading-spinner loading-sm" /> Проверка…
                </>
              ) : (
                "Проверить сертификат"
              )}
            </button>

            {hasLookup && !isLookingUp && (
              <div
                className={`rounded-2xl border p-4 ${resultStatus === "VALID" ? "border-success/40 bg-success/10" : resultStatus === "REVOKED" ? "border-warning/40 bg-warning/10" : "border-error/30 bg-error/10"}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm opacity-70">Результат проверки</span>
                  <span
                    className={`badge ${resultStatus === "VALID" ? "badge-success" : resultStatus === "REVOKED" ? "badge-warning" : "badge-error"}`}
                  >
                    {resultStatus}
                  </span>
                </div>
                <p className="mt-3 break-all font-mono text-xs">{lookupHash}</p>
                {resultExists && certificate && (
                  <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                    <div className="flex items-center gap-1">
                      Эмитент: <Address address={certificate[0]} />
                    </div>
                    <p>Зарегистрирован: {new Date(Number(certificate[1]) * 1000).toLocaleString("ru-RU")}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="card mt-6 border border-base-300 bg-base-100 shadow-sm">
        <div className="card-body gap-4">
          <div>
            <h2 className="card-title">Отзыв сертификата</h2>
            <p className="text-sm opacity-70">
              Отозвать документ может только владелец контракта. Запись об отзыве останется в блокчейне.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              className="input input-bordered min-w-0 flex-1 font-mono text-sm"
              placeholder="Хеш bytes32 сертификата"
              value={revokeInput}
              onChange={event => setRevokeInput(event.target.value)}
            />
            <button
              className="btn btn-warning"
              onClick={handleRevoke}
              disabled={isRevoking || !address || !isIssuer || !isCorrectNetwork}
            >
              {isRevoking ? (
                <>
                  <span className="loading loading-spinner loading-sm" /> Ожидание MetaMask…
                </>
              ) : (
                "Отозвать сертификат"
              )}
            </button>
          </div>
          {revokeError && <p className="alert alert-error py-2 text-sm">{revokeError}</p>}
          {lastTransaction && lastTransaction.action === "Отзыв сертификата" && (
            <div className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
              <p className="font-semibold">Отзыв завершён</p>
              <p className="mt-1 break-all font-mono text-xs">Транзакция: {lastTransaction.tx}</p>
            </div>
          )}
        </div>
      </section>

      <section className="card mt-6 border border-base-300 bg-base-100 shadow-sm">
        <div className="card-body">
          <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="card-title">История операций</h2>
              <p className="text-sm opacity-70">События регистрации и отзыва загружаются из локального блокчейна.</p>
            </div>
            <span className="badge badge-outline">{history.length} записей</span>
          </div>
          {historyLoading && <p className="py-4 text-sm opacity-70">Загружаем историю…</p>}
          {!historyLoading && history.length === 0 && <p className="py-4 text-sm opacity-70">Операций пока нет.</p>}
          {history.length > 0 && (
            <div className="overflow-x-auto">
              <table className="table table-zebra">
                <thead>
                  <tr>
                    <th>Операция</th>
                    <th>Хеш</th>
                    <th>Эмитент</th>
                    <th>Дата и время</th>
                    <th>Транзакция</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((item, index) => (
                    <tr key={`${item.transactionHash ?? item.hash}-${item.logIndex ?? index}`}>
                      <td>
                        <span className={`badge ${item.kind === "registered" ? "badge-success" : "badge-warning"}`}>
                          {item.kind === "registered" ? "Регистрация" : "Отзыв"}
                        </span>
                      </td>
                      <td className="font-mono text-xs" title={item.hash}>
                        {shortHash(item.hash)}
                      </td>
                      <td>
                        <Address address={item.issuer} />
                      </td>
                      <td className="whitespace-nowrap text-sm">
                        {item.timestamp
                          ? new Date(Number(item.timestamp) * 1000).toLocaleString("ru-RU")
                          : `Блок ${item.blockNumber?.toString() ?? "—"}`}
                      </td>
                      <td className="font-mono text-xs" title={item.transactionHash}>
                        {item.transactionHash ? shortHash(item.transactionHash) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {owner && (
        <div className="mt-5 flex flex-wrap items-center gap-2 text-sm opacity-70">
          <span>Владелец и эмитент контракта:</span>
          <Address address={owner} />
        </div>
      )}
    </main>
  );
}
