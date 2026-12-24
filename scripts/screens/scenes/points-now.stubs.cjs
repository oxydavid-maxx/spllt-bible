module.exports = [
  [/congregation\/congregationStore$|\.\/congregationStore$/, `const v = { value: 'youth', status: 'ready', change: async () => {}, save: async () => {} }; export const useCongregation = () => v, subscribeCongregation = () => () => {}, getCongregation = () => 'youth';`],
];
