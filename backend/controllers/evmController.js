const pool = require('../db');
const { createAlertsIfNew } = require('../services/alertsService');
const DAY_IN_MS = 86400000;

/**
 * Calcule les indicateurs EVM (Earned Value Management) à partir des tâches d'un projet.
 * Formules basées sur PMI (2017) / PMBOK.
 */
function calculateEVM(tasks, analysisDate) {
    let BAC = 0, VP = 0, VA = 0, CR = 0;

    tasks.forEach((task) => {
        const plannedCost = toFiniteNumber(task.planned_cost, 'planned_cost');
        const actualCost = toFiniteNumber(task.actual_cost, 'actual_cost');
        const progress = toFiniteNumber(task.progress_percent, 'progress_percent');

        BAC += plannedCost;
        CR += actualCost;
        VA += plannedCost * (progress / 100);

        // VP : proportion du planned_cost qui devrait être "consommée" à la date d'analyse,
        // selon une répartition linéaire entre planned_start et planned_end.
        if (task.planned_start && task.planned_end) {
            const start = parseTaskDate(task.planned_start, 'planned_start');
            const end = parseTaskDate(task.planned_end, 'planned_end');
            if (end < start) {
                throw new RangeError('planned_end must not be earlier than planned_start');
            }

            if (analysisDate >= end) {
                VP += plannedCost; // tâche entièrement planifiée à cette date
            } else if (analysisDate > start && end > start) {
                const progress = (analysisDate - start) / (end - start);
                VP += plannedCost * Math.min(Math.max(progress, 0), 1);
            }
            // si analysisDate <= start, VP += 0 (rien planifié encore)
        }
    });

    return calculateEVMValues({ BAC, VP, VA, CR });
}

function calculateEVMValues({ BAC, VP, VA, CR }) {
    const EC = VA - CR;
    const ED = VA - VP;
    const IPC = CR !== 0 ? VA / CR : null;
    const IPD = VP !== 0 ? VA / VP : null;
    const EAC = IPC !== null && IPC > 0 ? BAC / IPC : null;
    const ETC = EAC !== null ? EAC - CR : null;
    const VAC = EAC !== null ? BAC - EAC : null;
    const TCPI = (BAC - CR) !== 0 ? (BAC - VA) / (BAC - CR) : null;

    return {
        BAC, VP, VA, CR, EC, ED, IPC, IPD, EAC, ETC, VAC, TCPI,
    };
}

function formatIndicators(indicators) {
    return {
        BAC: round2(indicators.BAC),
        VP: round2(indicators.VP),
        VA: round2(indicators.VA),
        CR: round2(indicators.CR),
        EC: round2(indicators.EC),
        ED: round2(indicators.ED),
        IPC: indicators.IPC !== null ? round3(indicators.IPC) : null,
        IPD: indicators.IPD !== null ? round3(indicators.IPD) : null,
        EAC: indicators.EAC !== null ? round2(indicators.EAC) : null,
        ETC: indicators.ETC !== null ? round2(indicators.ETC) : null,
        VAC: indicators.VAC !== null ? round2(indicators.VAC) : null,
        TCPI: indicators.TCPI !== null ? round3(indicators.TCPI) : null,
    };
}

function toFiniteNumber(value, field) {
    if (value === null || value === undefined || value === '') return 0;
    const number = Number(value);
    if (!Number.isFinite(number)) {
        throw new TypeError(`${field} must be a finite number`);
    }
    return number;
}

function parseTaskDate(value, field) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
        throw new TypeError(`${field} must be a valid date`);
    }
    return date;
}

function parseAnalysisDate(value) {
    if (value === undefined) return new Date();
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
        ? date
        : null;
}

function estimateDelayDays(IPD, startDate, endDate) {
    if (IPD === null || !startDate || !endDate) return null;

    const start = parseTaskDate(startDate, 'start_date');
    const end = parseTaskDate(endDate, 'end_date');
    if (end <= start) return null;

    const totalDuration = (end - start) / DAY_IN_MS;
    return Math.round((1 - IPD) * totalDuration);
}

function round2(n) {
    return Math.round(n * 100) / 100;
}
function round3(n) {
    return Math.round(n * 1000) / 1000;
}

/**
 * GET /api/evm/:projectId?date=YYYY-MM-DD
 * Retourne les indicateurs EVM calculés pour un projet, à une date d'analyse donnée
 * (aujourd'hui par défaut). Vérifie aussi automatiquement les seuils d'alerte
 * (IPC/IPD) et crée les alertes correspondantes si nécessaire (étape 5).
 */
exports.getProjectEVM = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { date } = req.query;
        const numericProjectId = Number(projectId);
        const analysisDate = parseAnalysisDate(date);

        if (!Number.isSafeInteger(numericProjectId) || numericProjectId <= 0) {
            return res.status(400).json({ error: 'Identifiant de projet invalide.' });
        }
        if (!analysisDate) {
            return res.status(400).json({ error: 'La date doit être au format YYYY-MM-DD et être valide.' });
        }

        const tasksResult = await pool.query(
            `SELECT id, title, planned_cost, actual_cost, progress_percent,
              planned_start, planned_end, status
       FROM tasks
       WHERE project_id = $1`,
            [projectId]
        );

        if (tasksResult.rows.length === 0) {
            return res.status(404).json({
                error: "Aucune tâche trouvée pour ce projet. L'EVM nécessite des tâches avec planned_cost, planned_start et planned_end renseignés.",
            });
        }

        const rawIndicators = calculateEVM(tasksResult.rows, analysisDate);
        const indicators = formatIndicators(rawIndicators);

        // Approximation du document : (1 - IPD) × durée contractuelle.
        const projectResult = await pool.query(
            `SELECT start_date, end_date FROM projects WHERE id = $1`,
            [numericProjectId]
        );

        let delayEstimateDays = null;
        if (projectResult.rows.length > 0 && rawIndicators.IPD !== null) {
            const { start_date, end_date } = projectResult.rows[0];
            delayEstimateDays = estimateDelayDays(rawIndicators.IPD, start_date, end_date);
        }

        // --- Étape 5 : vérification automatique des seuils IPC/IPD ---
        // On ne déclenche l'évaluation que si IPC et IPD ont pu être calculés
        // (sinon CR ou VP valent 0 et la comparaison n'a pas de sens).
        let newAlerts = [];
        if (rawIndicators.IPC !== null && rawIndicators.IPD !== null) {
            try {
                newAlerts = await createAlertsIfNew(pool, numericProjectId, {
                    IPC: rawIndicators.IPC,
                    IPD: rawIndicators.IPD,
                    retard_jours: delayEstimateDays ?? 0,
                });
            } catch (alertErr) {
                // On ne fait jamais échouer la réponse EVM à cause des alertes :
                // on log seulement, le calcul EVM reste la priorité de cet endpoint.
                console.error('Alert evaluation error:', alertErr);
            }
        }

        res.json({
            projectId: numericProjectId,
            analysisDate: analysisDate.toISOString().split('T')[0],
            indicators,
            delayEstimateDays,
            taskCount: tasksResult.rows.length,
            newAlerts,
        });
    } catch (err) {
        console.error('EVM calculation error:', err);
        res.status(500).json({ error: 'Erreur serveur lors du calcul EVM' });
    }
};

exports.calculateEVM = calculateEVM;
exports.calculateEVMValues = calculateEVMValues;
exports.formatIndicators = formatIndicators;
exports.estimateDelayDays = estimateDelayDays;