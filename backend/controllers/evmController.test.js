const test = require('node:test');
const assert = require('node:assert/strict');
const {
    calculateEVM,
    calculateEVMValues,
    estimateDelayDays,
    formatIndicators,
} = require('./evmController');

test('calculates the PDF example without rounding intermediate values', () => {
    const result = calculateEVMValues({
        BAC: 125137759,
        VP: 112623983,
        VA: 48525885.5,
        CR: 42703285.5,
    });

    assert.equal(result.EC, 5822600);
    assert.equal(result.ED, -64098097.5);
    assert.ok(Math.abs(result.IPC - 1.1363501644) < 1e-10);
    assert.ok(Math.abs(result.IPD - 0.4308663591) < 1e-10);
    assert.ok(Math.abs(result.EAC - 110122533.45499887) < 0.01);
    assert.ok(Math.abs(result.ETC - 67419247.95499887) < 0.01);
    assert.ok(Math.abs(result.VAC - 15015225.545001134) < 0.01);
    assert.ok(Math.abs(result.TCPI - 0.9293669292) < 1e-10);

    const displayed = formatIndicators(result);
    assert.equal(displayed.IPD, 0.431);
    assert.equal(displayed.IPC, 1.136);
    assert.equal(
        estimateDelayDays(result.IPD, '2025-01-01', '2025-08-31'),
        138
    );
});

test('returns null for indices and forecasts with zero denominators', () => {
    const result = calculateEVMValues({ BAC: 0, VP: 0, VA: 0, CR: 0 });

    assert.equal(result.IPC, null);
    assert.equal(result.IPD, null);
    assert.equal(result.EAC, null);
    assert.equal(result.ETC, null);
    assert.equal(result.VAC, null);
    assert.equal(result.TCPI, null);
});

test('calculates planned value linearly across task dates', () => {
    const result = calculateEVM([
        {
            planned_cost: '100',
            actual_cost: '40',
            progress_percent: '50',
            planned_start: '2025-01-01',
            planned_end: '2025-01-11',
        },
    ], new Date('2025-01-06T00:00:00.000Z'));

    assert.equal(result.BAC, 100);
    assert.equal(result.VP, 50);
    assert.equal(result.VA, 50);
    assert.equal(result.CR, 40);
});
