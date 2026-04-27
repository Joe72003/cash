import React, { useEffect, useMemo, useState } from "react";
import "./App.css";

const EGP = new Intl.NumberFormat("en-EG", {
  style: "currency",
  currency: "EGP",
  maximumFractionDigits: 0,
});

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

const defaultSetup = {
  startingOperatingCash: 0,
  startingReserveBalance: 0,
  monthlyRevenueAvg: 0,
  monthlySupplierPaymentsAvg: 0,
  monthlyStaffSalariesAvg: 0,
  monthlyOtherOperatingCostsAvg: 0,
  monthlyOwnerSalary: 0,
  monthlyPlannedReserveContribution: 0,
  coreReserveTarget: 0,
};

const makeWeek = (weekNo) => ({
  weekNo,
  weekLabel: `Week ${weekNo}`,
  forecast: {
    customerIn: 0,
    otherIn: 0,
    suppliers: 0,
    staff: 0,
    ownerSalary: 0,
    otherOpexDev: 0,
    reserveTransfer: 0,
  },
  actual: {
    workshopServiceCash: 0,
    retailSparePartsCash: 0,
    b2bCollections: 0,
    oldDebtCollections: 0,
    otherCashIn: 0,
    suppliersCurrent: 0,
    suppliersOldOverdue: 0,
    staffPaid: 0,
    ownerSalary: 0,
    otherOpexDev: 0,
    reserveTransfer: 0,
  },
});

const defaultWeeks = Array.from({ length: 14 }, (_, i) => makeWeek(i + 1));

function safeStorageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // App still works without browser storage.
  }
}

function safeStorageRemove(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // App still works without browser storage.
  }
}

function loadInitial() {
  try {
    const saved = JSON.parse(safeStorageGet("rolling-cash-flow-app") || "null");
    if (saved?.setup && Array.isArray(saved?.weeks)) {
      return {
        setup: { ...defaultSetup, ...saved.setup },
        weeks: saved.weeks.map((w, i) => ({ ...makeWeek(i + 1), ...w })),
      };
    }
  } catch {
    // Fall back to defaults.
  }
  return { setup: defaultSetup, weeks: defaultWeeks };
}

function calcWeeks(setup, weeks) {
  let previousClosing = num(setup.startingOperatingCash);
  let reserveBalance = num(setup.startingReserveBalance);

  return weeks.map((week) => {
    const f = week.forecast || {};
    const a = week.actual || {};
    const openingCash = previousClosing;

    const fTotalIn = num(f.customerIn) + num(f.otherIn);
    const fTotalOut =
      num(f.suppliers) +
      num(f.staff) +
      num(f.ownerSalary) +
      num(f.otherOpexDev) +
      num(f.reserveTransfer);
    const fNetCashFlow = fTotalIn - fTotalOut;
    const fClosingCash = openingCash + fNetCashFlow;

    const totalCustomerCash = num(a.workshopServiceCash) + num(a.retailSparePartsCash);
    const totalOtherCashIn = num(a.b2bCollections) + num(a.oldDebtCollections) + num(a.otherCashIn);
    const actualTotalIn = totalCustomerCash + totalOtherCashIn;
    const totalSuppliersPaid = num(a.suppliersCurrent) + num(a.suppliersOldOverdue);
    const actualTotalOut =
      totalSuppliersPaid +
      num(a.staffPaid) +
      num(a.ownerSalary) +
      num(a.otherOpexDev) +
      num(a.reserveTransfer);
    const actualNetCashFlow = actualTotalIn - actualTotalOut;
    const actualClosingCash = openingCash + actualNetCashFlow;

    reserveBalance += num(a.reserveTransfer);
    const reserveGap = Math.max(0, num(setup.coreReserveTarget) - reserveBalance);
    const cashCoverageWeeks = actualTotalOut > 0 ? actualClosingCash / actualTotalOut : 0;

    previousClosing = actualClosingCash;

    return {
      ...week,
      openingCash,
      forecastTotals: { fTotalIn, fTotalOut, fNetCashFlow, fClosingCash },
      actualTotals: {
        totalCustomerCash,
        totalOtherCashIn,
        actualTotalIn,
        totalSuppliersPaid,
        actualTotalOut,
        actualNetCashFlow,
        actualClosingCash,
        reserveBalance,
        reserveGap,
        cashCoverageWeeks,
      },
    };
  });
}

function runCalculationTests() {
  const testSetup = {
    ...defaultSetup,
    startingOperatingCash: 1000,
    startingReserveBalance: 100,
    coreReserveTarget: 1000,
  };

  const testWeeks = [
    {
      weekNo: 1,
      weekLabel: "Week 1",
      forecast: {
        customerIn: 500,
        otherIn: 100,
        suppliers: 200,
        staff: 50,
        ownerSalary: 25,
        otherOpexDev: 25,
        reserveTransfer: 100,
      },
      actual: {
        workshopServiceCash: 300,
        retailSparePartsCash: 200,
        b2bCollections: 100,
        oldDebtCollections: 50,
        otherCashIn: 0,
        suppliersCurrent: 150,
        suppliersOldOverdue: 50,
        staffPaid: 100,
        ownerSalary: 50,
        otherOpexDev: 50,
        reserveTransfer: 100,
      },
    },
    makeWeek(2),
  ];

  const result = calcWeeks(testSetup, testWeeks);
  console.assert(result[0].forecastTotals.fTotalIn === 600, "Forecast total in should be 600");
  console.assert(result[0].forecastTotals.fTotalOut === 400, "Forecast total out should be 400");
  console.assert(result[0].actualTotals.actualTotalIn === 650, "Actual total in should be 650");
  console.assert(result[0].actualTotals.actualTotalOut === 500, "Actual total out should be 500");
  console.assert(result[0].actualTotals.actualClosingCash === 1150, "Actual closing cash should be 1150");
  console.assert(result[0].actualTotals.reserveBalance === 200, "Reserve balance should be 200");
  console.assert(result[0].actualTotals.reserveGap === 800, "Reserve gap should be 800");
  console.assert(result[1].openingCash === 1150, "Week 2 opening should equal Week 1 closing");
}

function MoneyInput({ value, onChange }) {
  return (
    <input
      type="number"
      value={value ?? 0}
      onChange={(e) => onChange(num(e.target.value))}
      className="money-input"
    />
  );
}

function MetricCard({ title, value, tone = "normal", sub }) {
  return (
    <div className={`metric-card ${tone}`}>
      <p className="metric-title">{title}</p>
      <p className="metric-value">{value}</p>
      {sub && <p className="metric-sub">{sub}</p>}
    </div>
  );
}

function LineChart({ rows }) {
  const width = 760;
  const height = 220;
  const pad = 28;
  const values = rows.map((r) => r.actualTotals.actualClosingCash);
  const max = Math.max(1000, ...values);
  const min = Math.min(0, ...values);
  const x = (i) => pad + (i * (width - pad * 2)) / Math.max(1, rows.length - 1);
  const y = (v) => height - pad - ((v - min) * (height - pad * 2)) / Math.max(1, max - min);
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Actual Closing Cash Trend</h3>
        <span>auto-calculated</span>
      </div>
      <div className="chart-scroll">
        <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg">
          <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} className="axis" />
          <line x1={pad} y1={pad} x2={pad} y2={height - pad} className="axis" />
          <polyline points={points} fill="none" className="chart-line" />
          {rows.map((r, i) => (
            <g key={r.weekNo}>
              <circle cx={x(i)} cy={y(r.actualTotals.actualClosingCash)} r="4" className="chart-dot" />
              <text x={x(i)} y={height - 6} textAnchor="middle" className="chart-label">
                {r.weekNo}
              </text>
            </g>
          ))}
          <text x={pad} y={18} className="chart-label">
            {EGP.format(max)}
          </text>
          <text x={pad} y={height - 34} className="chart-label">
            {EGP.format(min)}
          </text>
        </svg>
      </div>
    </div>
  );
}

function EditableTable({ rows, setWeeks, mode }) {
  const update = (weekIndex, group, key, value) => {
    setWeeks((current) =>
      current.map((w, i) => (i === weekIndex ? { ...w, [group]: { ...w[group], [key]: value } } : w)),
    );
  };

  const forecastCols = [
    ["customerIn", "Customer In"],
    ["otherIn", "Other In"],
    ["suppliers", "Suppliers"],
    ["staff", "Staff"],
    ["ownerSalary", "Owner Salary"],
    ["otherOpexDev", "Other OpEx/Dev"],
    ["reserveTransfer", "Reserve Transfer"],
  ];

  const actualCols = [
    ["workshopServiceCash", "Workshop/Service Cash"],
    ["retailSparePartsCash", "Retail Spare Parts Cash"],
    ["b2bCollections", "B2B Collections"],
    ["oldDebtCollections", "Old Debt Collections"],
    ["otherCashIn", "Other Cash In"],
    ["suppliersCurrent", "Suppliers Current"],
    ["suppliersOldOverdue", "Suppliers Old/Overdue"],
    ["staffPaid", "Staff Paid"],
    ["ownerSalary", "Owner Salary"],
    ["otherOpexDev", "Other OpEx/Dev"],
    ["reserveTransfer", "Reserve Transfer"],
  ];

  const cols = mode === "forecast" ? forecastCols : actualCols;
  const group = mode === "forecast" ? "forecast" : "actual";

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th className="sticky-col">Week</th>
            {cols.map(([key, label]) => (
              <th key={key}>{label}</th>
            ))}
            <th>Total In</th>
            <th>Total Out</th>
            <th>Net Cash Flow</th>
            <th>Closing Cash</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const totals = mode === "forecast" ? r.forecastTotals : r.actualTotals;
            const totalIn = mode === "forecast" ? totals.fTotalIn : totals.actualTotalIn;
            const totalOut = mode === "forecast" ? totals.fTotalOut : totals.actualTotalOut;
            const net = mode === "forecast" ? totals.fNetCashFlow : totals.actualNetCashFlow;
            const closing = mode === "forecast" ? totals.fClosingCash : totals.actualClosingCash;

            return (
              <tr key={r.weekNo}>
                <td className="sticky-col week-cell">{r.weekLabel}</td>
                {cols.map(([key]) => (
                  <td key={key}>
                    <MoneyInput value={r[group]?.[key]} onChange={(v) => update(i, group, key, v)} />
                  </td>
                ))}
                <td className="amount">{EGP.format(totalIn)}</td>
                <td className="amount">{EGP.format(totalOut)}</td>
                <td className={`amount ${net < 0 ? "negative" : "positive"}`}>{EGP.format(net)}</td>
                <td className={`amount strong ${closing < 100000 ? "warning-text" : ""}`}>{EGP.format(closing)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SetupForm({ setup, setSetup }) {
  const rows = [
    ["startingOperatingCash", "Starting Operating Cash"],
    ["startingReserveBalance", "Starting Reserve Balance"],
    ["monthlyRevenueAvg", "Monthly Revenue Avg"],
    ["monthlySupplierPaymentsAvg", "Monthly Supplier Payments Avg"],
    ["monthlyStaffSalariesAvg", "Monthly Staff Salaries Avg"],
    ["monthlyOtherOperatingCostsAvg", "Monthly Other Operating Costs Avg"],
    ["monthlyOwnerSalary", "Monthly Owner Salary"],
    ["monthlyPlannedReserveContribution", "Monthly Planned Reserve Contribution"],
    ["coreReserveTarget", "Core Reserve Target"],
  ];

  return (
    <div className="setup-grid">
      {rows.map(([key, label]) => (
        <div key={key} className="setup-card">
          <label>{label}</label>
          <MoneyInput value={setup[key]} onChange={(v) => setSetup((s) => ({ ...s, [key]: v }))} />
        </div>
      ))}
    </div>
  );
}

function exportCsv(rows) {
  const headers = [
    "Week",
    "Opening Cash",
    "Forecast Total In",
    "Forecast Total Out",
    "Forecast Closing Cash",
    "Actual Total In",
    "Actual Total Out",
    "Actual Net Cash Flow",
    "Actual Closing Cash",
    "Reserve Balance",
    "Reserve Gap",
    "Cash Coverage Weeks",
  ];

  const body = rows.map((r) => [
    r.weekLabel,
    r.openingCash,
    r.forecastTotals.fTotalIn,
    r.forecastTotals.fTotalOut,
    r.forecastTotals.fClosingCash,
    r.actualTotals.actualTotalIn,
    r.actualTotals.actualTotalOut,
    r.actualTotals.actualNetCashFlow,
    r.actualTotals.actualClosingCash,
    r.actualTotals.reserveBalance,
    r.actualTotals.reserveGap,
    r.actualTotals.cashCoverageWeeks,
  ]);

  const csv = [headers, ...body]
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "rolling-cash-flow-export.csv";
  a.click();
  URL.revokeObjectURL(url);
}

function SummaryTable({ rows }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {[
              "Week",
              "Opening",
              "Forecast Closing",
              "Actual In",
              "Actual Out",
              "Actual Net",
              "Actual Closing",
              "Reserve",
              "Gap",
              "Coverage",
            ].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.weekNo}>
              <td className="week-cell">{r.weekLabel}</td>
              <td className="amount">{EGP.format(r.openingCash)}</td>
              <td className="amount">{EGP.format(r.forecastTotals.fClosingCash)}</td>
              <td className="amount">{EGP.format(r.actualTotals.actualTotalIn)}</td>
              <td className="amount">{EGP.format(r.actualTotals.actualTotalOut)}</td>
              <td className={`amount ${r.actualTotals.actualNetCashFlow < 0 ? "negative" : "positive"}`}>
                {EGP.format(r.actualTotals.actualNetCashFlow)}
              </td>
              <td className="amount strong">{EGP.format(r.actualTotals.actualClosingCash)}</td>
              <td className="amount">{EGP.format(r.actualTotals.reserveBalance)}</td>
              <td className="amount">{EGP.format(r.actualTotals.reserveGap)}</td>
              <td className="amount">{r.actualTotals.cashCoverageWeeks.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function App() {
  const initial = useMemo(loadInitial, []);
  const [setup, setSetup] = useState(initial.setup);
  const [weeks, setWeeks] = useState(initial.weeks);
  const [tab, setTab] = useState("actual");

  const rows = useMemo(() => calcWeeks(setup, weeks), [setup, weeks]);
  const latest = rows[rows.length - 1];
  const negativeWeeks = rows.filter((r) => r.actualTotals.actualNetCashFlow < 0).length;

  useEffect(() => {
    runCalculationTests();
  }, []);

  useEffect(() => {
    safeStorageSet("rolling-cash-flow-app", JSON.stringify({ setup, weeks }));
  }, [setup, weeks]);

  const reset = () => {
    setSetup(defaultSetup);
    setWeeks(defaultWeeks);
    safeStorageRemove("rolling-cash-flow-app");
  };

  return (
    <div className="app-page">
      <div className="container">
        <header className="header">
          <div>
            <p className="eyebrow">Auto Spare Parts Business</p>
            <h1>Rolling Cash Flow App</h1>
            <p className="description">
              Enter weekly forecast before the week starts, then update actual cash-in and cash-out after the week ends. The app calculates closing cash, reserve balance, reserve gap, and cash coverage automatically.
            </p>
          </div>
          <div className="actions">
            <button className="btn secondary" onClick={reset}>Reset</button>
            <button className="btn primary" onClick={() => exportCsv(rows)}>Export CSV</button>
          </div>
        </header>

        <section className="metrics-grid">
          <MetricCard
            title="Latest Actual Closing Cash"
            value={EGP.format(latest.actualTotals.actualClosingCash)}
            tone={latest.actualTotals.actualClosingCash < 100000 ? "warn" : "good"}
            sub="Equivalent to closing cash in Excel"
          />
          <MetricCard
            title="Reserve Balance"
            value={EGP.format(latest.actualTotals.reserveBalance)}
            tone={latest.actualTotals.reserveBalance >= setup.coreReserveTarget ? "good" : "normal"}
            sub={`Target: ${EGP.format(setup.coreReserveTarget)}`}
          />
          <MetricCard
            title="Reserve Gap"
            value={EGP.format(latest.actualTotals.reserveGap)}
            tone={latest.actualTotals.reserveGap === 0 ? "good" : "warn"}
            sub="Amount still needed to reach target"
          />
          <MetricCard
            title="Cash Coverage"
            value={`${latest.actualTotals.cashCoverageWeeks.toFixed(2)} weeks`}
            tone={latest.actualTotals.cashCoverageWeeks < 1 ? "bad" : latest.actualTotals.cashCoverageWeeks < 2 ? "warn" : "good"}
            sub={`${negativeWeeks} weeks with negative actual net cash flow`}
          />
        </section>

        <LineChart rows={rows} />

        <nav className="tabs">
          <button className={tab === "actual" ? "active" : ""} onClick={() => setTab("actual")}>Actual Weekly Detail</button>
          <button className={tab === "forecast" ? "active" : ""} onClick={() => setTab("forecast")}>Forecast</button>
          <button className={tab === "setup" ? "active" : ""} onClick={() => setTab("setup")}>Setup</button>
          <button className={tab === "summary" ? "active" : ""} onClick={() => setTab("summary")}>Summary</button>
        </nav>

        {tab === "actual" && (
          <section className="section">
            <div className="note">
              Tip: workshop/service cash + retail spare parts cash are customer cash. B2B collections and old debt collections are tracked separately so you can see how much came from old receivables.
            </div>
            <EditableTable rows={rows} setWeeks={setWeeks} mode="actual" />
          </section>
        )}

        {tab === "forecast" && (
          <section className="section">
            <div className="note">
              Use this before the week starts to plan supplier payments, staff, owner salary, operating/development costs, and planned reserve transfer.
            </div>
            <EditableTable rows={rows} setWeeks={setWeeks} mode="forecast" />
          </section>
        )}

        {tab === "setup" && (
          <section className="section">
            <SetupForm setup={setup} setSetup={setSetup} />
          </section>
        )}

        {tab === "summary" && (
          <section className="section">
            <SummaryTable rows={rows} />
          </section>
        )}
      </div>
    </div>
  );
}
