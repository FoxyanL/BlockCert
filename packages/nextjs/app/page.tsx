"use client";

import { useEffect, useMemo, useState } from "react";
import { Address } from "@scaffold-ui/components";
import { useAccount } from "wagmi";
import {
  useScaffoldEventHistory,
  useScaffoldReadContract,
  useScaffoldWriteContract,
  useTargetNetwork,
} from "~~/hooks/scaffold-eth";

const isAddress = (value: string): boolean => /^0x[a-fA-F0-9]{40}$/.test(value);

export default function Home() {
  const { address: connectedAddress } = useAccount();
  const { targetNetwork } = useTargetNetwork();

  // EVENTS: live history of GradeSet events emitted by GradesManager.
  // The actual Solidity event in Lab 10 is named GradeSet (not GradeUpdated).
  const { data: gradeEvents, isLoading: isLoadingGradeEvents } = useScaffoldEventHistory({
    contractName: "GradesManager",
    eventName: "GradeSet",
    watch: true,
    blockData: true,
  });

  // READ: grade of the connected account (no transaction / no gas).
  const { data: myGrade, refetch: refetchMyGrade } = useScaffoldReadContract({
    contractName: "GradesManager",
    functionName: "getMyGrade",
    watch: true,
  });

  // READ: grade of any student address (no transaction / no gas).
  const [lookupAddr, setLookupAddr] = useState("");
  const lookupArgs = useMemo(() => {
    return [lookupAddr as `0x${string}`] as const;
  }, [lookupAddr]);

  const { data: lookedUpGrade, refetch: refetchLookup } = useScaffoldReadContract({
    contractName: "GradesManager",
    functionName: "getGrade",
    args: lookupArgs,
    query: { enabled: isAddress(lookupAddr) },
    watch: true,
  });

  // WRITE: teacher sets or updates a student's grade.
  const [studentAddr, setStudentAddr] = useState("");
  const [gradeVal, setGradeVal] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { writeContractAsync, isMining } = useScaffoldWriteContract({
    contractName: "GradesManager",
  });

  const gradeNumber = Number(gradeVal);
  const canSubmit =
    isAddress(studentAddr) &&
    gradeVal.trim() !== "" &&
    Number.isInteger(gradeNumber) &&
    gradeNumber >= 0 &&
    gradeNumber <= 100 &&
    !isMining;

  useEffect(() => {
    if (connectedAddress) {
      setLookupAddr(current => current || connectedAddress);
    }
  }, [connectedAddress]);

  async function handleSetGrade() {
    try {
      setError(null);
      if (!isAddress(studentAddr)) {
        throw new Error("Введите корректный адрес студента (0x...)");
      }
      if (gradeVal.trim() === "" || !Number.isInteger(gradeNumber) || gradeNumber < 0 || gradeNumber > 100) {
        throw new Error("Оценка должна быть целым числом от 0 до 100");
      }

      await writeContractAsync({
        functionName: "setGrade",
        args: [studentAddr as `0x${string}`, gradeNumber],
      });
      setGradeVal("");
      await Promise.all([refetchMyGrade?.(), refetchLookup?.()]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Transaction failed");
    }
  }

  return (
    <main className="flex grow flex-col items-center pt-10">
      <div className="w-full max-w-4xl px-5">
        <h1 className="text-center">
          <span className="mb-2 block text-2xl">Grades Manager</span>
          <span className="block text-4xl font-bold">Чтение и запись оценок</span>
        </h1>

        <div className="mt-6 flex flex-col items-center justify-center space-x-2">
          <p className="my-2 font-medium">Подключённый адрес:</p>
          <Address address={connectedAddress} chain={targetNetwork} />
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          <section className="rounded-3xl bg-base-100 p-6 shadow">
            <h2 className="mb-3 text-xl font-semibold">Моя оценка</h2>
            <p className="text-lg">{myGrade !== undefined ? <b>{myGrade.toString()}</b> : "--"}</p>
            <p className="mt-2 text-sm opacity-70">Обновляется автоматически (watch: true)</p>
          </section>

          <section className="rounded-3xl bg-base-100 p-6 shadow">
            <h2 className="mb-3 text-xl font-semibold">Проверить оценку студента</h2>
            <label className="mb-2 block text-sm">Адрес студента (0x...)</label>
            <input
              className="input input-bordered w-full"
              placeholder="0x..."
              value={lookupAddr}
              onChange={event => setLookupAddr(event.target.value.trim())}
            />
            <p className="mt-3">
              Оценка: <b>{lookedUpGrade !== undefined ? lookedUpGrade.toString() : "--"}</b>
            </p>
          </section>
        </div>

        <section className="mt-8 rounded-3xl bg-base-100 p-6 shadow">
          <h2 className="mb-3 text-xl font-semibold">Выставить / обновить оценку</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm">Адрес студента</label>
              <input
                className="input input-bordered w-full"
                placeholder="0x..."
                value={studentAddr}
                onChange={event => setStudentAddr(event.target.value.trim())}
              />
            </div>
            <div>
              <label className="mb-2 block text-sm">Оценка (0..100)</label>
              <input
                className="input input-bordered w-full"
                placeholder="Например: 95"
                inputMode="numeric"
                value={gradeVal}
                onChange={event => setGradeVal(event.target.value)}
              />
            </div>
          </div>
          {error && <p className="mt-2 text-error">{error}</p>}
          <button className="btn btn-primary mt-4" onClick={handleSetGrade} disabled={!canSubmit}>
            {isMining ? "Подтвердите в MetaMask..." : "Сохранить оценку"}
          </button>
          <p className="mt-2 text-sm opacity-70">
            Запись требует подтверждения в MetaMask и создаёт транзакцию в локальной сети.
          </p>
        </section>

        {/* EVENTS: history of grade updates from the blockchain. */}
        <section className="mt-8 rounded-3xl bg-base-100 p-6 shadow">
          <h2 className="mb-3 text-xl font-semibold">История выставления оценок</h2>
          {isLoadingGradeEvents && <p className="opacity-70">Загрузка истории событий...</p>}
          {!isLoadingGradeEvents && (!gradeEvents || gradeEvents.length === 0) && (
            <p className="opacity-70">Пока нет событий GradeSet</p>
          )}
          {gradeEvents && gradeEvents.length > 0 && (
            <div className="divide-y divide-base-300">
              {gradeEvents.map((event, index) => {
                const timestamp = event.blockData?.timestamp;
                const eventTime = timestamp
                  ? new Date(Number(timestamp) * 1000).toLocaleString("ru-RU")
                  : `Блок ${event.blockNumber?.toString() ?? "--"}`;

                return (
                  <div key={`${event.transactionHash ?? "tx"}-${event.logIndex ?? index}`} className="py-3 text-sm">
                    <p className="break-all">
                      <b>{event.args.by}</b> выставил оценку <b>{event.args.grade?.toString() ?? "--"}</b>
                      {" студенту "}
                      <b>{event.args.student}</b>
                    </p>
                    <p className="mt-1 opacity-60">{eventTime}</p>
                    {event.transactionHash && (
                      <p className="mt-1 break-all font-mono text-xs opacity-50">Tx: {event.transactionHash}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
