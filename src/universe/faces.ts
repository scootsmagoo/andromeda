/** People whose own words, or somebody else's, say what they look like, by seed. Everybody else is as luck has it. */
export const KNOWN = new Map<number, { sex?: 'male' | 'female'; old?: boolean }>([[0x3e11, { sex: 'female', old: true }], [0x101, { sex: 'male' }], [0x202, { sex: 'female' }], [0x404, { sex: 'male' }], [0x606, { sex: 'female' }], [0x909, { sex: 'male' }]]);
