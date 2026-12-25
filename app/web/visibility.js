/* Shared visibility rules for the dashboard and local preview tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WeeklyVisibility = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function normalizeVisibility(value, accounts, characters) {
    const source = value && typeof value === 'object' ? value : {};
    const knownAccounts = new Set(accounts.map(account => account.id));
    const knownCharacters = new Set(characters.map(character => character.id));
    const clean = (items, known) => Array.isArray(items) ? [...new Set(items.filter(id => typeof id === 'string' && known.has(id)))] : [];
    return {hiddenAccounts:clean(source.hiddenAccounts,knownAccounts),hiddenCharacters:clean(source.hiddenCharacters,knownCharacters)};
  }
  function isTracked(character, preferences) {
    return !preferences.hiddenAccounts.includes(character.account) && !preferences.hiddenCharacters.includes(character.id);
  }
  function trackedCharacters(characters, preferences) {
    return characters.filter(character => isTracked(character, preferences));
  }
  function accountNavigation(accounts,characters,preferences,selected) {
    const tracked=trackedCharacters(characters,preferences);
    const counts=new Map();
    for(const char of tracked) counts.set(char.account,(counts.get(char.account)||0)+1);
    const entries=[{id:'all',count:tracked.length}];
    for(const {id} of accounts) if(counts.has(id)) entries.push({id,count:counts.get(id)});
    return {entries,selected:entries.some(entry=>entry.id===selected)?selected:'all'};
  }
  return {normalizeVisibility,isTracked,trackedCharacters,accountNavigation};
});
