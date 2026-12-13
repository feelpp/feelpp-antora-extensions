const {register: registerTooboxNavigation} = require('./toolbox-navigation.js')
const {register: registerListing} = require('./listing.js')
const {register: registerLunr} = require('./lunr.js')
const {register: registerPagefind} = require('./pagefind.js')
const {register: registerJupyter} = require('./jupyter.js')

module.exports.register = (thisContext, args) => {
  registerTooboxNavigation.call(thisContext, args)
  registerListing.call(thisContext, args)
  if (args.config.pagefind) registerPagefind.call(thisContext, args)
  else registerLunr.call(thisContext, args)
  if (args.config.jupyter !== false) registerJupyter.call(thisContext, args)
}
