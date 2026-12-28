"use client";

import { useState } from "react";

const findings = [
  {
    id: "ARES-001",
    name: "SSH Open to the Internet",
    resource: "EC2 Instance",
    severity: "Critical",
    service: "Amazon EC2",
    description: "SSH access is allowed from any IP address (0.0.0.0/0).",
    recommendation: "Restrict SSH access to trusted IP addresses only.",
  },
  {
    id: "ARES-002",
    name: "S3 Bucket Public Access",
    resource: "S3 Bucket",
    severity: "High",
    service: "Amazon S3",
    description: "An S3 bucket may allow public access.",
    recommendation: "Enable S3 Block Public Access settings.",
  },
  {
    id: "ARES-003",
    name: "EBS Volume Not Encrypted",
    resource: "EBS Volume",
    severity: "Medium",
    service: "Amazon EBS",
    description: "An EBS volume is not encrypted.",
    recommendation: "Enable encryption for EBS volumes.",
  },
];

export default function Home() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [active, setActive] = useState("Overview");
  const [selected, setSelected] = useState(findings[0]);
  const [approved, setApproved] = useState(false);

  // AI Assistant state
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<
    { role: "user" | "assistant"; text: string }[]
  >([
    {
      role: "assistant",
      text: "Hello! I'm ARES AI Assistant. Ask me about your security findings, risks, or recommended fixes.",
    },
  ]);

  const menu = [
    "Overview",
    "Findings",
    "Fixes & Approval",
    "History",
    "AI Assistant",
  ];

  const severityColor = (severity: string) => {
    if (severity === "Critical") return "text-red-400 bg-red-500/10";
    if (severity === "High") return "text-orange-400 bg-orange-500/10";
    return "text-yellow-300 bg-yellow-500/10";
  };

  // Demo AI response engine
  const sendMessage = () => {
    const question = chatInput.trim();
    if (!question) return;

    const q = question.toLowerCase();
    let answer = "";

    if (q.includes("ssh")) {
      answer =
        "SSH is open to the internet (0.0.0.0/0). This is a Critical risk because attackers may attempt unauthorized access. Recommendation: restrict SSH access to trusted IP addresses only.";
    } else if (q.includes("s3") || q.includes("bucket")) {
      answer =
        "The S3 bucket may allow public access. This is a High risk because sensitive data could be exposed. Recommendation: enable S3 Block Public Access.";
    } else if (q.includes("ebs") || q.includes("encrypt")) {
      answer =
        "An EBS volume is not encrypted. This is a Medium risk because stored data may not have encryption protection. Recommendation: enable encryption for EBS volumes.";
    } else if (
      q.includes("critical") ||
      q.includes("dangerous") ||
      q.includes("serious") ||
      q.includes("worst")
    ) {
      answer =
        "The most critical finding is SSH Open to the Internet (ARES-001). Restrict SSH access to trusted IP addresses as soon as possible.";
    } else if (
      q.includes("all") ||
      q.includes("findings") ||
      q.includes("issues")
    ) {
      answer =
        "ARES currently has 3 demo findings: 1 Critical issue (SSH Open to the Internet), 1 High issue (S3 Bucket Public Access), and 1 Medium issue (EBS Volume Not Encrypted).";
    } else if (
      q.includes("fix") ||
      q.includes("recommend") ||
      q.includes("solution") ||
      q.includes("remediation")
    ) {
      answer =
        "ARES recommends three actions: restrict SSH access, enable S3 Block Public Access, and enable EBS volume encryption. All changes require human approval.";
    } else if (
      q.includes("hello") ||
      q.includes("hi") ||
      q.includes("hey")
    ) {
      answer =
        "Hello! I'm ARES AI Assistant. I can help you understand security findings, explain risks, and suggest remediation steps.";
    } else {
      answer =
        "I can help you understand the SSH, S3, and EBS security findings, explain their severity, and suggest remediation steps. Try asking about one of these issues.";
    }

    setChatMessages((prev) => [
      ...prev,
      { role: "user", text: question },
      { role: "assistant", text: answer },
    ]);

    setChatInput("");
  };

  if (!loggedIn) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080d18] px-5 text-white">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#101a2b] p-8">
          <h1 className="text-center text-4xl font-bold tracking-widest text-cyan-400">
            ARES
          </h1>
          <p className="mt-3 text-center text-sm text-slate-400">
            Cloud Security Platform
          </p>

          <h2 className="mt-10 text-2xl font-semibold">Welcome back</h2>
          <p className="mt-2 text-sm text-slate-400">
            Sign in to your workspace
          </p>

          <input
            className="mt-7 w-full rounded-lg border border-slate-700 bg-[#080d18] p-3 text-white"
            placeholder="Email address"
            type="email"
          />

          <input
            className="mt-4 w-full rounded-lg border border-slate-700 bg-[#080d18] p-3 text-white"
            placeholder="Password"
            type="password"
          />

          <button
            onClick={() => setLoggedIn(true)}
            className="mt-6 w-full rounded-lg bg-cyan-500 p-3 font-bold text-slate-950"
          >
            Sign In
          </button>

          <p className="mt-5 text-center text-xs text-slate-500">
            Demo login · No real authentication
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#080d18] text-slate-100 md:flex">
      <aside className="w-full border-b border-slate-800 bg-[#0d1525] p-6 md:min-h-screen md:w-64 md:border-b-0 md:border-r">
        <h1 className="text-3xl font-bold tracking-[0.25em] text-cyan-400">
          ARES
        </h1>

        <p className="mb-10 mt-2 text-xs tracking-widest text-slate-500">
          CLOUD SECURITY PLATFORM
        </p>

        <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-slate-500">
          Workspace
        </p>

        <nav className="flex flex-wrap gap-2 md:flex-col">
          {menu.map((item) => (
            <button
              key={item}
              onClick={() => setActive(item)}
              className={`rounded-lg px-4 py-3 text-left text-sm ${
                active === item
                  ? "bg-cyan-400/10 font-semibold text-cyan-300"
                  : "text-slate-400 hover:bg-slate-800"
              }`}
            >
              {item}
            </button>
          ))}
        </nav>

        <div className="mt-10 rounded-xl border border-slate-800 bg-[#111d30] p-4">
          <p className="text-xs text-slate-500">CONNECTED ACCOUNT</p>
          <p className="mt-2 font-medium">AWS Demo Account</p>
          <p className="mt-1 text-xs text-amber-400">Demo data only</p>
        </div>
      </aside>

      <section className="min-w-0 flex-1 p-5 md:p-10">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">ARES / Workspace</p>
            <h2 className="mt-2 text-3xl font-bold">{active}</h2>
          </div>

          <span className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300">
            Demo Environment
          </span>
        </header>

        <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-300">
          Demo mode — sample data only. No live AWS scan has been performed.
        </div>

        {/* OVERVIEW */}
        {active === "Overview" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ["Security Score", "68/100"],
                ["Critical Issues", "1"],
                ["High Risk", "1"],
                ["Total Findings", "3"],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-xl border border-slate-800 bg-[#101a2b] p-5"
                >
                  <p className="text-sm text-slate-400">{label}</p>
                  <p className="mt-4 text-3xl font-bold text-cyan-300">
                    {value}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-8 rounded-xl border border-slate-800 bg-[#101a2b] p-6">
              <h3 className="mb-5 text-lg font-semibold">
                Recent Security Findings
              </h3>

              {findings.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setSelected(item);
                    setActive("Findings");
                  }}
                  className="mb-3 flex w-full flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 p-4 text-left hover:border-cyan-500/40"
                >
                  <span>{item.name}</span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs ${severityColor(
                      item.severity
                    )}`}
                  >
                    {item.severity}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {/* FINDINGS */}
        {active === "Findings" && (
          <div className="grid gap-6 xl:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-[#101a2b] p-5">
              <h3 className="mb-5 text-lg font-semibold">Detected Issues</h3>

              <div className="space-y-3">
                {findings.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setSelected(item);
                      setApproved(false);
                    }}
                    className={`w-full rounded-lg border p-4 text-left transition ${
                      selected.id === item.id
                        ? "border-cyan-500/60 bg-cyan-500/5"
                        : "border-slate-800 hover:border-slate-600"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">
                        {item.name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-1 text-xs ${severityColor(
                          item.severity
                        )}`}
                      >
                        {item.severity}
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-slate-500">
                      {item.id} · {item.service}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#101a2b] p-6">
              <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
                Finding Details
              </p>

              <h3 className="mt-4 text-xl font-bold">{selected.name}</h3>
              <p className="mt-2 text-sm text-slate-500">{selected.id}</p>

              <div className="mt-5">
                <span
                  className={`rounded-full px-3 py-1 text-xs ${severityColor(
                    selected.severity
                  )}`}
                >
                  {selected.severity} Severity
                </span>
              </div>

              <div className="mt-7 border-t border-slate-800 pt-5">
                <p className="text-sm font-semibold">Affected Resource</p>
                <p className="mt-2 text-sm text-slate-400">
                  {selected.resource}
                </p>
              </div>

              <div className="mt-6">
                <p className="text-sm font-semibold">Security Issue</p>
                <p className="mt-2 text-sm leading-6 text-slate-400">
                  {selected.description}
                </p>
              </div>

              <div className="mt-6 rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-4">
                <p className="text-sm font-semibold text-cyan-300">
                  Recommended Remediation
                </p>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  {selected.recommendation}
                </p>
              </div>

              <button
                onClick={() => {
                  setApproved(false);
                  setActive("Fixes & Approval");
                }}
                className="mt-6 w-full rounded-lg bg-cyan-500 px-4 py-3 font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Review Proposed Fix
              </button>
            </div>
          </div>
        )}

        {/* FIXES & APPROVAL */}
        {active === "Fixes & Approval" && (
          <div className="rounded-xl border border-slate-800 bg-[#101a2b] p-6">
            <h3 className="text-xl font-bold">Review Proposed Fix</h3>

            <p className="mt-4 text-sm text-slate-400">
              Security issue: {selected.name}
            </p>

            <p className="mt-3 text-sm text-slate-400">
              Recommended action: {selected.recommendation}
            </p>

            <div className="mt-6 rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
              <p className="text-sm text-amber-300">
                Demo mode: No changes will be made to AWS.
              </p>
            </div>

            <button
              onClick={() => setApproved(true)}
              className="mt-6 rounded-lg bg-cyan-500 px-6 py-3 font-semibold text-slate-950"
            >
              Approve Proposed Fix
            </button>

            {approved && (
              <p className="mt-4 font-semibold text-green-400">
                Demo approval recorded successfully.
              </p>
            )}
          </div>
        )}

        {/* HISTORY */}
        {active === "History" && (
          <div className="rounded-xl border border-slate-800 bg-[#101a2b] p-6">
            <h3 className="mb-6 text-xl font-bold">Activity History</h3>

            {[
              ["Security scan completed", "ARES Demo Account", "Completed"],
              ["SSH vulnerability detected", "EC2 Instance", "Critical"],
              ["Fix approval recorded", "Demo approval", "Approved"],
            ].map(([action, resource, status], index) => (
              <div
                key={index}
                className="flex flex-wrap justify-between gap-3 border-b border-slate-800 py-5"
              >
                <div>
                  <p className="font-semibold">{action}</p>
                  <p className="mt-1 text-sm text-slate-500">{resource}</p>
                </div>

                <span className="text-sm text-cyan-400">{status}</span>
              </div>
            ))}
          </div>
        )}

        {/* AI ASSISTANT */}
        {active === "AI Assistant" && (
          <div className="rounded-xl border border-slate-800 bg-[#101a2b] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-semibold text-cyan-300">
                  ARES AI Assistant
                </h3>
                <p className="mt-2 text-sm text-slate-400">
                  Your security analysis assistant
                </p>
              </div>

              <span className="rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1 text-xs text-green-400">
                Demo Assistant Online
              </span>
            </div>

            <div className="mt-6 h-[380px] space-y-4 overflow-y-auto rounded-lg border border-slate-800 bg-[#080d18] p-4">
              {chatMessages.map((message, index) => (
                <div
                  key={index}
                  className={`flex ${
                    message.role === "user"
                      ? "justify-end"
                      : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl p-4 text-sm leading-6 ${
                      message.role === "user"
                        ? "bg-cyan-500 text-slate-950"
                        : "border border-slate-700 bg-[#152238] text-slate-200"
                    }`}
                  >
                    {message.text}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") sendMessage();
                }}
                placeholder="Ask ARES about a security issue..."
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#080d18] p-3 text-white outline-none focus:border-cyan-500"
              />

              <button
                onClick={sendMessage}
                className="rounded-lg bg-cyan-500 px-6 py-3 font-semibold text-slate-950 hover:bg-cyan-400"
              >
                Send
              </button>
            </div>

            <div className="mt-5">
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-500">
                Suggested Questions
              </p>

              <div className="flex flex-wrap gap-2">
                {[
                  "What is the most critical issue?",
                  "How can I fix SSH?",
                  "Explain the S3 risk",
                  "Show me all findings",
                ].map((question) => (
                  <button
                    key={question}
                    onClick={() => {
                      setChatInput(question);
                    }}
                    className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:border-cyan-500 hover:text-cyan-300"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-5 text-xs text-slate-500">
              Demo AI · Responses use predefined rules. No live AI model is
              connected yet.
            </p>
          </div>
        )}

        <footer className="mt-10 border-t border-slate-800 pt-5 text-xs text-slate-600">
          ARES © 2026 · Security intelligence. Human authority.
        </footer>
      </section>
    </main>
  );
}