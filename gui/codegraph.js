// Read-only CodeGraph queries through the sqlite3 CLI.

const CODE_EXT_RE = /\.(?:ts|tsx|js|jsx|mjs|cjs|java|go)$/;

function sqlQuote(value) {
    return "'" + String(value || "").replace(/'/g, "''") + "'";
}

async function runSql(Process, dbPath, sql) {
    const result = await Process.RunAsync({
        program: "sqlite3",
        args: ["-json", dbPath, sql],
        timeout: 15,
    });
    if (!result || !result.ok) {
        throw new Error((result && (result.error || result.stderr)) || "sqlite3 查询失败");
    }
    const text = String(result.stdout || "").trim();
    if (!text) return [];
    return JSON.parse(text);
}

function mapNodeRow(row) {
    return {
        id: row.id,
        kind: row.kind || "",
        name: row.name || "",
        qualifiedName: row.qualified_name || "",
        language: row.language || "",
        signature: row.signature || "",
        returnType: row.return_type || "",
        visibility: row.visibility || "",
        isExported: !!row.is_exported,
        startLine: Number(row.start_line || 0),
        endLine: Number(row.end_line || 0),
        filePath: row.file_path || "",
    };
}

async function queryContractNodes(Process, dbPath) {
    const rows = await runSql(
        Process,
        dbPath,
        "SELECT id, kind, name, qualified_name, language, signature, return_type, visibility, is_exported, start_line, end_line, file_path, docstring " +
            "FROM nodes WHERE docstring LIKE '%@contract%' " +
            "AND kind IN ('function','method','class','interface','struct') " +
            "ORDER BY file_path, start_line, name",
    );
    return rows.map((row) => ({ ...mapNodeRow(row), docstring: row.docstring || "" }));
}

async function queryContractNode(Process, dbPath, nodeId) {
    if (!nodeId) return null;
    const rows = await runSql(
        Process,
        dbPath,
        "SELECT id, kind, name, qualified_name, language, signature, return_type, visibility, is_exported, start_line, end_line, file_path, docstring " +
            "FROM nodes WHERE id = " + sqlQuote(nodeId) + " LIMIT 1",
    );
    const row = rows && rows[0];
    return row ? { ...mapNodeRow(row), docstring: row.docstring || "" } : null;
}

async function queryCallsOut(Process, dbPath, nodeIds, limit) {
    const ids = (nodeIds || []).filter(Boolean);
    if (!ids.length) return [];
    const quoted = ids.map((id) => sqlQuote(id)).join(",");
    const rows = await runSql(
        Process,
        dbPath,
        "SELECT e.source AS from_id, n.id, n.kind, n.name, n.qualified_name, n.language, n.signature, n.return_type, n.visibility, n.is_exported, n.start_line, n.end_line, n.file_path, " +
            "CASE WHEN n.docstring LIKE '%@contract%' THEN n.docstring ELSE '' END AS docstring " +
            "FROM edges e JOIN nodes n ON n.id = e.target " +
            "WHERE e.kind = 'calls' AND e.source IN (" +
            quoted +
            ") ORDER BY e.source, n.file_path, n.start_line, n.name LIMIT " +
            Math.max(1, Math.min(2000, Number(limit) || 800)),
    );
    return rows.map((row) => ({ fromId: row.from_id, node: { ...mapNodeRow(row), docstring: row.docstring || "" } }));
}

async function queryCallsIn(Process, dbPath, nodeIds, limit) {
    const ids = (nodeIds || []).filter(Boolean);
    if (!ids.length) return [];
    const quoted = ids.map((id) => sqlQuote(id)).join(",");
    const rows = await runSql(
        Process,
        dbPath,
        "SELECT e.target AS to_id, n.id, n.kind, n.name, n.qualified_name, n.language, n.signature, n.return_type, n.visibility, n.is_exported, n.start_line, n.end_line, n.file_path, " +
            "CASE WHEN n.docstring LIKE '%@contract%' THEN n.docstring ELSE '' END AS docstring " +
            "FROM edges e JOIN nodes n ON n.id = e.source " +
            "WHERE e.kind = 'calls' AND e.target IN (" +
            quoted +
            ") ORDER BY e.target, n.file_path, n.start_line, n.name LIMIT " +
            Math.max(1, Math.min(2000, Number(limit) || 800)),
    );
    return rows.map((row) => ({ toId: row.to_id, node: { ...mapNodeRow(row), docstring: row.docstring || "" } }));
}

module.exports = {
    CODE_EXT_RE,
    queryContractNodes,
    queryContractNode,
    queryCallsOut,
    queryCallsIn,
};
