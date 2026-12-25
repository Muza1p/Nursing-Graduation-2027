// Read through to v1 only when a v2 value has never been saved.
// Leave original keys intact for rollback on the same origin.
export const platformCache = {
  getItem(key: string) {
    const value = window.localStorage.getItem('nursing-v2:' + key);
    return value === null
      ? window.localStorage.getItem(key)
      : value === '#deleted'
        ? null
        : value;
  },
  setItem(key: string, value: string) {
    window.localStorage.setItem('nursing-v2:' + key, value);
  },
  removeItem(key: string) {
    window.localStorage.setItem('nursing-v2:' + key, '#deleted');
  },
};
