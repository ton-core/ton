/**
 * Copyright (c) Whales Corp.
 * All Rights Reserved.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Address, beginCell, Cell } from 'ton-core';
import { TonClient } from './TonClient';

const testAddress = Address.parse('EQCD39VS5jcptHL8vMjEXrzGaRcCVYto7HUn4bpAOg8xqB2N');

// Toncenter v2 serializes a cell stack entry as a TL-JSON object:
// {"@type": "tvm.stackEntryCell", "cell": {"@type": "tvm.cell", "bytes": "<base64 boc>"}}
// and a number entry as {"@type": "tvm.stackEntryNumber", "number": {"@type": "tvm.numberDecimal", "number": "123"}}.
function cellEntry(cell: Cell) {
    return {
        '@type': 'tvm.stackEntryCell',
        cell: { '@type': 'tvm.cell', bytes: cell.toBoc().toString('base64') },
    };
}

function numberEntry(value: string) {
    return {
        '@type': 'tvm.stackEntryNumber',
        number: { '@type': 'tvm.numberDecimal', number: value },
    };
}

// Answer runGetMethod with a canned toncenter v2 stack, without touching the network.
function mockedClient(stack: unknown[]) {
    return new TonClient({
        endpoint: 'https://example.invalid/jsonRPC',
        httpAdapter: async (config: any): Promise<any> => ({
            data: {
                ok: true,
                result: { gas_used: 1, exit_code: 0, stack },
            },
            status: 200,
            statusText: 'OK',
            headers: {},
            config,
        }),
    });
}

describe('TonClient runMethod stack parsing', () => {
    it('should parse a tuple of cells returned by a get method (issue #31)', async () => {
        const cellA = beginCell().storeUint(1, 32).endCell();
        const cellB = beginCell().storeUint(2, 32).endCell();
        const client = mockedClient([
            ['tuple', { elements: [cellEntry(cellA), cellEntry(cellB)] }],
        ]);

        const res = await client.runMethod(testAddress, 'get_foo');
        const tuple = res.stack.readTuple();
        expect(tuple.remaining).toBe(2);
        expect(tuple.readCell().equals(cellA)).toBe(true);
        expect(tuple.readCell().equals(cellB)).toBe(true);
    });

    it('should parse numbers and cells nested in a tuple', async () => {
        const cell = beginCell().storeUint(42, 32).endCell();
        const client = mockedClient([
            ['tuple', { elements: [numberEntry('123'), cellEntry(cell)] }],
        ]);

        const res = await client.runMethod(testAddress, 'get_foo');
        const tuple = res.stack.readTuple();
        expect(tuple.remaining).toBe(2);
        expect(tuple.readBigNumber()).toBe(123n);
        expect(tuple.readCell().equals(cell)).toBe(true);
    });
});
