// @bun
var __create = Object.create;
var __getProtoOf = Object.getPrototypeOf;
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
function __accessProp(key) {
  return this[key];
}
var __toESMCache_node;
var __toESMCache_esm;
var __toESM = (mod, isNodeMode, target) => {
  var canCache = mod != null && typeof mod === "object";
  if (canCache) {
    var cache = isNodeMode ? __toESMCache_node ??= new WeakMap : __toESMCache_esm ??= new WeakMap;
    var cached = cache.get(mod);
    if (cached)
      return cached;
  }
  target = mod != null ? __create(__getProtoOf(mod)) : {};
  const to = isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", { value: mod, enumerable: true }) : target;
  if (mod && typeof mod === "object" || typeof mod === "function") {
    for (let key of __getOwnPropNames(mod))
      if (!__hasOwnProp.call(to, key))
        __defProp(to, key, {
          get: __accessProp.bind(mod, key),
          enumerable: true
        });
  }
  if (canCache)
    cache.set(mod, to);
  return to;
};
var __commonJS = (cb, mod) => () => (mod || cb((mod = { exports: {} }).exports, mod), mod.exports);

// node_modules/ajv/dist/compile/codegen/code.js
var require_code = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.regexpCode = exports.getEsmExportName = exports.getProperty = exports.safeStringify = exports.stringify = exports.strConcat = exports.addCodeArg = exports.str = exports._ = exports.nil = exports._Code = exports.Name = exports.IDENTIFIER = exports._CodeOrName = undefined;

  class _CodeOrName {
  }
  exports._CodeOrName = _CodeOrName;
  exports.IDENTIFIER = /^[a-z$_][a-z$_0-9]*$/i;

  class Name extends _CodeOrName {
    constructor(s) {
      super();
      if (!exports.IDENTIFIER.test(s))
        throw new Error("CodeGen: name must be a valid identifier");
      this.str = s;
    }
    toString() {
      return this.str;
    }
    emptyStr() {
      return false;
    }
    get names() {
      return { [this.str]: 1 };
    }
  }
  exports.Name = Name;

  class _Code extends _CodeOrName {
    constructor(code) {
      super();
      this._items = typeof code === "string" ? [code] : code;
    }
    toString() {
      return this.str;
    }
    emptyStr() {
      if (this._items.length > 1)
        return false;
      const item = this._items[0];
      return item === "" || item === '""';
    }
    get str() {
      var _a;
      return (_a = this._str) !== null && _a !== undefined ? _a : this._str = this._items.reduce((s, c) => `${s}${c}`, "");
    }
    get names() {
      var _a;
      return (_a = this._names) !== null && _a !== undefined ? _a : this._names = this._items.reduce((names, c) => {
        if (c instanceof Name)
          names[c.str] = (names[c.str] || 0) + 1;
        return names;
      }, {});
    }
  }
  exports._Code = _Code;
  exports.nil = new _Code("");
  function _(strs, ...args) {
    const code = [strs[0]];
    let i = 0;
    while (i < args.length) {
      addCodeArg(code, args[i]);
      code.push(strs[++i]);
    }
    return new _Code(code);
  }
  exports._ = _;
  var plus = new _Code("+");
  function str(strs, ...args) {
    const expr = [safeStringify(strs[0])];
    let i = 0;
    while (i < args.length) {
      expr.push(plus);
      addCodeArg(expr, args[i]);
      expr.push(plus, safeStringify(strs[++i]));
    }
    optimize(expr);
    return new _Code(expr);
  }
  exports.str = str;
  function addCodeArg(code, arg) {
    if (arg instanceof _Code)
      code.push(...arg._items);
    else if (arg instanceof Name)
      code.push(arg);
    else
      code.push(interpolate(arg));
  }
  exports.addCodeArg = addCodeArg;
  function optimize(expr) {
    let i = 1;
    while (i < expr.length - 1) {
      if (expr[i] === plus) {
        const res = mergeExprItems(expr[i - 1], expr[i + 1]);
        if (res !== undefined) {
          expr.splice(i - 1, 3, res);
          continue;
        }
        expr[i++] = "+";
      }
      i++;
    }
  }
  function mergeExprItems(a, b) {
    if (b === '""')
      return a;
    if (a === '""')
      return b;
    if (typeof a == "string") {
      if (b instanceof Name || a[a.length - 1] !== '"')
        return;
      if (typeof b != "string")
        return `${a.slice(0, -1)}${b}"`;
      if (b[0] === '"')
        return a.slice(0, -1) + b.slice(1);
      return;
    }
    if (typeof b == "string" && b[0] === '"' && !(a instanceof Name))
      return `"${a}${b.slice(1)}`;
    return;
  }
  function strConcat(c1, c2) {
    return c2.emptyStr() ? c1 : c1.emptyStr() ? c2 : str`${c1}${c2}`;
  }
  exports.strConcat = strConcat;
  function interpolate(x) {
    return typeof x == "number" || typeof x == "boolean" || x === null ? x : safeStringify(Array.isArray(x) ? x.join(",") : x);
  }
  function stringify(x) {
    return new _Code(safeStringify(x));
  }
  exports.stringify = stringify;
  function safeStringify(x) {
    return JSON.stringify(x).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  }
  exports.safeStringify = safeStringify;
  function getProperty(key) {
    return typeof key == "string" && exports.IDENTIFIER.test(key) ? new _Code(`.${key}`) : _`[${key}]`;
  }
  exports.getProperty = getProperty;
  function getEsmExportName(key) {
    if (typeof key == "string" && exports.IDENTIFIER.test(key)) {
      return new _Code(`${key}`);
    }
    throw new Error(`CodeGen: invalid export name: ${key}, use explicit $id name mapping`);
  }
  exports.getEsmExportName = getEsmExportName;
  function regexpCode(rx) {
    return new _Code(rx.toString());
  }
  exports.regexpCode = regexpCode;
});

// node_modules/ajv/dist/compile/codegen/scope.js
var require_scope = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.ValueScope = exports.ValueScopeName = exports.Scope = exports.varKinds = exports.UsedValueState = undefined;
  var code_1 = require_code();

  class ValueError extends Error {
    constructor(name) {
      super(`CodeGen: "code" for ${name} not defined`);
      this.value = name.value;
    }
  }
  var UsedValueState;
  (function(UsedValueState) {
    UsedValueState[UsedValueState["Started"] = 0] = "Started";
    UsedValueState[UsedValueState["Completed"] = 1] = "Completed";
  })(UsedValueState || (exports.UsedValueState = UsedValueState = {}));
  exports.varKinds = {
    const: new code_1.Name("const"),
    let: new code_1.Name("let"),
    var: new code_1.Name("var")
  };

  class Scope {
    constructor({ prefixes, parent } = {}) {
      this._names = {};
      this._prefixes = prefixes;
      this._parent = parent;
    }
    toName(nameOrPrefix) {
      return nameOrPrefix instanceof code_1.Name ? nameOrPrefix : this.name(nameOrPrefix);
    }
    name(prefix) {
      return new code_1.Name(this._newName(prefix));
    }
    _newName(prefix) {
      const ng = this._names[prefix] || this._nameGroup(prefix);
      return `${prefix}${ng.index++}`;
    }
    _nameGroup(prefix) {
      var _a, _b;
      if (((_b = (_a = this._parent) === null || _a === undefined ? undefined : _a._prefixes) === null || _b === undefined ? undefined : _b.has(prefix)) || this._prefixes && !this._prefixes.has(prefix)) {
        throw new Error(`CodeGen: prefix "${prefix}" is not allowed in this scope`);
      }
      return this._names[prefix] = { prefix, index: 0 };
    }
  }
  exports.Scope = Scope;

  class ValueScopeName extends code_1.Name {
    constructor(prefix, nameStr) {
      super(nameStr);
      this.prefix = prefix;
    }
    setValue(value, { property, itemIndex }) {
      this.value = value;
      this.scopePath = (0, code_1._)`.${new code_1.Name(property)}[${itemIndex}]`;
    }
  }
  exports.ValueScopeName = ValueScopeName;
  var line = (0, code_1._)`\n`;

  class ValueScope extends Scope {
    constructor(opts) {
      super(opts);
      this._values = {};
      this._scope = opts.scope;
      this.opts = { ...opts, _n: opts.lines ? line : code_1.nil };
    }
    get() {
      return this._scope;
    }
    name(prefix) {
      return new ValueScopeName(prefix, this._newName(prefix));
    }
    value(nameOrPrefix, value) {
      var _a;
      if (value.ref === undefined)
        throw new Error("CodeGen: ref must be passed in value");
      const name = this.toName(nameOrPrefix);
      const { prefix } = name;
      const valueKey = (_a = value.key) !== null && _a !== undefined ? _a : value.ref;
      let vs = this._values[prefix];
      if (vs) {
        const _name = vs.get(valueKey);
        if (_name)
          return _name;
      } else {
        vs = this._values[prefix] = new Map;
      }
      vs.set(valueKey, name);
      const s = this._scope[prefix] || (this._scope[prefix] = []);
      const itemIndex = s.length;
      s[itemIndex] = value.ref;
      name.setValue(value, { property: prefix, itemIndex });
      return name;
    }
    getValue(prefix, keyOrRef) {
      const vs = this._values[prefix];
      if (!vs)
        return;
      return vs.get(keyOrRef);
    }
    scopeRefs(scopeName, values = this._values) {
      return this._reduceValues(values, (name) => {
        if (name.scopePath === undefined)
          throw new Error(`CodeGen: name "${name}" has no value`);
        return (0, code_1._)`${scopeName}${name.scopePath}`;
      });
    }
    scopeCode(values = this._values, usedValues, getCode) {
      return this._reduceValues(values, (name) => {
        if (name.value === undefined)
          throw new Error(`CodeGen: name "${name}" has no value`);
        return name.value.code;
      }, usedValues, getCode);
    }
    _reduceValues(values, valueCode, usedValues = {}, getCode) {
      let code = code_1.nil;
      for (const prefix in values) {
        const vs = values[prefix];
        if (!vs)
          continue;
        const nameSet = usedValues[prefix] = usedValues[prefix] || new Map;
        vs.forEach((name) => {
          if (nameSet.has(name))
            return;
          nameSet.set(name, UsedValueState.Started);
          let c = valueCode(name);
          if (c) {
            const def = this.opts.es5 ? exports.varKinds.var : exports.varKinds.const;
            code = (0, code_1._)`${code}${def} ${name} = ${c};${this.opts._n}`;
          } else if (c = getCode === null || getCode === undefined ? undefined : getCode(name)) {
            code = (0, code_1._)`${code}${c}${this.opts._n}`;
          } else {
            throw new ValueError(name);
          }
          nameSet.set(name, UsedValueState.Completed);
        });
      }
      return code;
    }
  }
  exports.ValueScope = ValueScope;
});

// node_modules/ajv/dist/compile/codegen/index.js
var require_codegen = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.or = exports.and = exports.not = exports.CodeGen = exports.operators = exports.varKinds = exports.ValueScopeName = exports.ValueScope = exports.Scope = exports.Name = exports.regexpCode = exports.stringify = exports.getProperty = exports.nil = exports.strConcat = exports.str = exports._ = undefined;
  var code_1 = require_code();
  var scope_1 = require_scope();
  var code_2 = require_code();
  Object.defineProperty(exports, "_", { enumerable: true, get: function() {
    return code_2._;
  } });
  Object.defineProperty(exports, "str", { enumerable: true, get: function() {
    return code_2.str;
  } });
  Object.defineProperty(exports, "strConcat", { enumerable: true, get: function() {
    return code_2.strConcat;
  } });
  Object.defineProperty(exports, "nil", { enumerable: true, get: function() {
    return code_2.nil;
  } });
  Object.defineProperty(exports, "getProperty", { enumerable: true, get: function() {
    return code_2.getProperty;
  } });
  Object.defineProperty(exports, "stringify", { enumerable: true, get: function() {
    return code_2.stringify;
  } });
  Object.defineProperty(exports, "regexpCode", { enumerable: true, get: function() {
    return code_2.regexpCode;
  } });
  Object.defineProperty(exports, "Name", { enumerable: true, get: function() {
    return code_2.Name;
  } });
  var scope_2 = require_scope();
  Object.defineProperty(exports, "Scope", { enumerable: true, get: function() {
    return scope_2.Scope;
  } });
  Object.defineProperty(exports, "ValueScope", { enumerable: true, get: function() {
    return scope_2.ValueScope;
  } });
  Object.defineProperty(exports, "ValueScopeName", { enumerable: true, get: function() {
    return scope_2.ValueScopeName;
  } });
  Object.defineProperty(exports, "varKinds", { enumerable: true, get: function() {
    return scope_2.varKinds;
  } });
  exports.operators = {
    GT: new code_1._Code(">"),
    GTE: new code_1._Code(">="),
    LT: new code_1._Code("<"),
    LTE: new code_1._Code("<="),
    EQ: new code_1._Code("==="),
    NEQ: new code_1._Code("!=="),
    NOT: new code_1._Code("!"),
    OR: new code_1._Code("||"),
    AND: new code_1._Code("&&"),
    ADD: new code_1._Code("+")
  };

  class Node {
    optimizeNodes() {
      return this;
    }
    optimizeNames(_names, _constants) {
      return this;
    }
  }

  class Def extends Node {
    constructor(varKind, name, rhs) {
      super();
      this.varKind = varKind;
      this.name = name;
      this.rhs = rhs;
    }
    render({ es5, _n }) {
      const varKind = es5 ? scope_1.varKinds.var : this.varKind;
      const rhs = this.rhs === undefined ? "" : ` = ${this.rhs}`;
      return `${varKind} ${this.name}${rhs};` + _n;
    }
    optimizeNames(names, constants) {
      if (!names[this.name.str])
        return;
      if (this.rhs)
        this.rhs = optimizeExpr(this.rhs, names, constants);
      return this;
    }
    get names() {
      return this.rhs instanceof code_1._CodeOrName ? this.rhs.names : {};
    }
  }

  class Assign extends Node {
    constructor(lhs, rhs, sideEffects) {
      super();
      this.lhs = lhs;
      this.rhs = rhs;
      this.sideEffects = sideEffects;
    }
    render({ _n }) {
      return `${this.lhs} = ${this.rhs};` + _n;
    }
    optimizeNames(names, constants) {
      if (this.lhs instanceof code_1.Name && !names[this.lhs.str] && !this.sideEffects)
        return;
      this.rhs = optimizeExpr(this.rhs, names, constants);
      return this;
    }
    get names() {
      const names = this.lhs instanceof code_1.Name ? {} : { ...this.lhs.names };
      return addExprNames(names, this.rhs);
    }
  }

  class AssignOp extends Assign {
    constructor(lhs, op, rhs, sideEffects) {
      super(lhs, rhs, sideEffects);
      this.op = op;
    }
    render({ _n }) {
      return `${this.lhs} ${this.op}= ${this.rhs};` + _n;
    }
  }

  class Label extends Node {
    constructor(label) {
      super();
      this.label = label;
      this.names = {};
    }
    render({ _n }) {
      return `${this.label}:` + _n;
    }
  }

  class Break extends Node {
    constructor(label) {
      super();
      this.label = label;
      this.names = {};
    }
    render({ _n }) {
      const label = this.label ? ` ${this.label}` : "";
      return `break${label};` + _n;
    }
  }

  class Throw extends Node {
    constructor(error) {
      super();
      this.error = error;
    }
    render({ _n }) {
      return `throw ${this.error};` + _n;
    }
    get names() {
      return this.error.names;
    }
  }

  class AnyCode extends Node {
    constructor(code) {
      super();
      this.code = code;
    }
    render({ _n }) {
      return `${this.code};` + _n;
    }
    optimizeNodes() {
      return `${this.code}` ? this : undefined;
    }
    optimizeNames(names, constants) {
      this.code = optimizeExpr(this.code, names, constants);
      return this;
    }
    get names() {
      return this.code instanceof code_1._CodeOrName ? this.code.names : {};
    }
  }

  class ParentNode extends Node {
    constructor(nodes = []) {
      super();
      this.nodes = nodes;
    }
    render(opts) {
      return this.nodes.reduce((code, n) => code + n.render(opts), "");
    }
    optimizeNodes() {
      const { nodes } = this;
      let i = nodes.length;
      while (i--) {
        const n = nodes[i].optimizeNodes();
        if (Array.isArray(n))
          nodes.splice(i, 1, ...n);
        else if (n)
          nodes[i] = n;
        else
          nodes.splice(i, 1);
      }
      return nodes.length > 0 ? this : undefined;
    }
    optimizeNames(names, constants) {
      const { nodes } = this;
      let i = nodes.length;
      while (i--) {
        const n = nodes[i];
        if (n.optimizeNames(names, constants))
          continue;
        subtractNames(names, n.names);
        nodes.splice(i, 1);
      }
      return nodes.length > 0 ? this : undefined;
    }
    get names() {
      return this.nodes.reduce((names, n) => addNames(names, n.names), {});
    }
  }

  class BlockNode extends ParentNode {
    render(opts) {
      return "{" + opts._n + super.render(opts) + "}" + opts._n;
    }
  }

  class Root extends ParentNode {
  }

  class Else extends BlockNode {
  }
  Else.kind = "else";

  class If extends BlockNode {
    constructor(condition, nodes) {
      super(nodes);
      this.condition = condition;
    }
    render(opts) {
      let code = `if(${this.condition})` + super.render(opts);
      if (this.else)
        code += "else " + this.else.render(opts);
      return code;
    }
    optimizeNodes() {
      super.optimizeNodes();
      const cond = this.condition;
      if (cond === true)
        return this.nodes;
      let e = this.else;
      if (e) {
        const ns = e.optimizeNodes();
        e = this.else = Array.isArray(ns) ? new Else(ns) : ns;
      }
      if (e) {
        if (cond === false)
          return e instanceof If ? e : e.nodes;
        if (this.nodes.length)
          return this;
        return new If(not(cond), e instanceof If ? [e] : e.nodes);
      }
      if (cond === false || !this.nodes.length)
        return;
      return this;
    }
    optimizeNames(names, constants) {
      var _a;
      this.else = (_a = this.else) === null || _a === undefined ? undefined : _a.optimizeNames(names, constants);
      if (!(super.optimizeNames(names, constants) || this.else))
        return;
      this.condition = optimizeExpr(this.condition, names, constants);
      return this;
    }
    get names() {
      const names = super.names;
      addExprNames(names, this.condition);
      if (this.else)
        addNames(names, this.else.names);
      return names;
    }
  }
  If.kind = "if";

  class For extends BlockNode {
  }
  For.kind = "for";

  class ForLoop extends For {
    constructor(iteration) {
      super();
      this.iteration = iteration;
    }
    render(opts) {
      return `for(${this.iteration})` + super.render(opts);
    }
    optimizeNames(names, constants) {
      if (!super.optimizeNames(names, constants))
        return;
      this.iteration = optimizeExpr(this.iteration, names, constants);
      return this;
    }
    get names() {
      return addNames(super.names, this.iteration.names);
    }
  }

  class ForRange extends For {
    constructor(varKind, name, from, to) {
      super();
      this.varKind = varKind;
      this.name = name;
      this.from = from;
      this.to = to;
    }
    render(opts) {
      const varKind = opts.es5 ? scope_1.varKinds.var : this.varKind;
      const { name, from, to } = this;
      return `for(${varKind} ${name}=${from}; ${name}<${to}; ${name}++)` + super.render(opts);
    }
    get names() {
      const names = addExprNames(super.names, this.from);
      return addExprNames(names, this.to);
    }
  }

  class ForIter extends For {
    constructor(loop, varKind, name, iterable) {
      super();
      this.loop = loop;
      this.varKind = varKind;
      this.name = name;
      this.iterable = iterable;
    }
    render(opts) {
      return `for(${this.varKind} ${this.name} ${this.loop} ${this.iterable})` + super.render(opts);
    }
    optimizeNames(names, constants) {
      if (!super.optimizeNames(names, constants))
        return;
      this.iterable = optimizeExpr(this.iterable, names, constants);
      return this;
    }
    get names() {
      return addNames(super.names, this.iterable.names);
    }
  }

  class Func extends BlockNode {
    constructor(name, args, async) {
      super();
      this.name = name;
      this.args = args;
      this.async = async;
    }
    render(opts) {
      const _async = this.async ? "async " : "";
      return `${_async}function ${this.name}(${this.args})` + super.render(opts);
    }
  }
  Func.kind = "func";

  class Return extends ParentNode {
    render(opts) {
      return "return " + super.render(opts);
    }
  }
  Return.kind = "return";

  class Try extends BlockNode {
    render(opts) {
      let code = "try" + super.render(opts);
      if (this.catch)
        code += this.catch.render(opts);
      if (this.finally)
        code += this.finally.render(opts);
      return code;
    }
    optimizeNodes() {
      var _a, _b;
      super.optimizeNodes();
      (_a = this.catch) === null || _a === undefined || _a.optimizeNodes();
      (_b = this.finally) === null || _b === undefined || _b.optimizeNodes();
      return this;
    }
    optimizeNames(names, constants) {
      var _a, _b;
      super.optimizeNames(names, constants);
      (_a = this.catch) === null || _a === undefined || _a.optimizeNames(names, constants);
      (_b = this.finally) === null || _b === undefined || _b.optimizeNames(names, constants);
      return this;
    }
    get names() {
      const names = super.names;
      if (this.catch)
        addNames(names, this.catch.names);
      if (this.finally)
        addNames(names, this.finally.names);
      return names;
    }
  }

  class Catch extends BlockNode {
    constructor(error) {
      super();
      this.error = error;
    }
    render(opts) {
      return `catch(${this.error})` + super.render(opts);
    }
  }
  Catch.kind = "catch";

  class Finally extends BlockNode {
    render(opts) {
      return "finally" + super.render(opts);
    }
  }
  Finally.kind = "finally";

  class CodeGen {
    constructor(extScope, opts = {}) {
      this._values = {};
      this._blockStarts = [];
      this._constants = {};
      this.opts = { ...opts, _n: opts.lines ? `
` : "" };
      this._extScope = extScope;
      this._scope = new scope_1.Scope({ parent: extScope });
      this._nodes = [new Root];
    }
    toString() {
      return this._root.render(this.opts);
    }
    name(prefix) {
      return this._scope.name(prefix);
    }
    scopeName(prefix) {
      return this._extScope.name(prefix);
    }
    scopeValue(prefixOrName, value) {
      const name = this._extScope.value(prefixOrName, value);
      const vs = this._values[name.prefix] || (this._values[name.prefix] = new Set);
      vs.add(name);
      return name;
    }
    getScopeValue(prefix, keyOrRef) {
      return this._extScope.getValue(prefix, keyOrRef);
    }
    scopeRefs(scopeName) {
      return this._extScope.scopeRefs(scopeName, this._values);
    }
    scopeCode() {
      return this._extScope.scopeCode(this._values);
    }
    _def(varKind, nameOrPrefix, rhs, constant) {
      const name = this._scope.toName(nameOrPrefix);
      if (rhs !== undefined && constant)
        this._constants[name.str] = rhs;
      this._leafNode(new Def(varKind, name, rhs));
      return name;
    }
    const(nameOrPrefix, rhs, _constant) {
      return this._def(scope_1.varKinds.const, nameOrPrefix, rhs, _constant);
    }
    let(nameOrPrefix, rhs, _constant) {
      return this._def(scope_1.varKinds.let, nameOrPrefix, rhs, _constant);
    }
    var(nameOrPrefix, rhs, _constant) {
      return this._def(scope_1.varKinds.var, nameOrPrefix, rhs, _constant);
    }
    assign(lhs, rhs, sideEffects) {
      return this._leafNode(new Assign(lhs, rhs, sideEffects));
    }
    add(lhs, rhs) {
      return this._leafNode(new AssignOp(lhs, exports.operators.ADD, rhs));
    }
    code(c) {
      if (typeof c == "function")
        c();
      else if (c !== code_1.nil)
        this._leafNode(new AnyCode(c));
      return this;
    }
    object(...keyValues) {
      const code = ["{"];
      for (const [key, value] of keyValues) {
        if (code.length > 1)
          code.push(",");
        code.push(key);
        if (key !== value || this.opts.es5) {
          code.push(":");
          (0, code_1.addCodeArg)(code, value);
        }
      }
      code.push("}");
      return new code_1._Code(code);
    }
    if(condition, thenBody, elseBody) {
      this._blockNode(new If(condition));
      if (thenBody && elseBody) {
        this.code(thenBody).else().code(elseBody).endIf();
      } else if (thenBody) {
        this.code(thenBody).endIf();
      } else if (elseBody) {
        throw new Error('CodeGen: "else" body without "then" body');
      }
      return this;
    }
    elseIf(condition) {
      return this._elseNode(new If(condition));
    }
    else() {
      return this._elseNode(new Else);
    }
    endIf() {
      return this._endBlockNode(If, Else);
    }
    _for(node, forBody) {
      this._blockNode(node);
      if (forBody)
        this.code(forBody).endFor();
      return this;
    }
    for(iteration, forBody) {
      return this._for(new ForLoop(iteration), forBody);
    }
    forRange(nameOrPrefix, from, to, forBody, varKind = this.opts.es5 ? scope_1.varKinds.var : scope_1.varKinds.let) {
      const name = this._scope.toName(nameOrPrefix);
      return this._for(new ForRange(varKind, name, from, to), () => forBody(name));
    }
    forOf(nameOrPrefix, iterable, forBody, varKind = scope_1.varKinds.const) {
      const name = this._scope.toName(nameOrPrefix);
      if (this.opts.es5) {
        const arr = iterable instanceof code_1.Name ? iterable : this.var("_arr", iterable);
        return this.forRange("_i", 0, (0, code_1._)`${arr}.length`, (i) => {
          this.var(name, (0, code_1._)`${arr}[${i}]`);
          forBody(name);
        });
      }
      return this._for(new ForIter("of", varKind, name, iterable), () => forBody(name));
    }
    forIn(nameOrPrefix, obj, forBody, varKind = this.opts.es5 ? scope_1.varKinds.var : scope_1.varKinds.const) {
      if (this.opts.ownProperties) {
        return this.forOf(nameOrPrefix, (0, code_1._)`Object.keys(${obj})`, forBody);
      }
      const name = this._scope.toName(nameOrPrefix);
      return this._for(new ForIter("in", varKind, name, obj), () => forBody(name));
    }
    endFor() {
      return this._endBlockNode(For);
    }
    label(label) {
      return this._leafNode(new Label(label));
    }
    break(label) {
      return this._leafNode(new Break(label));
    }
    return(value) {
      const node = new Return;
      this._blockNode(node);
      this.code(value);
      if (node.nodes.length !== 1)
        throw new Error('CodeGen: "return" should have one node');
      return this._endBlockNode(Return);
    }
    try(tryBody, catchCode, finallyCode) {
      if (!catchCode && !finallyCode)
        throw new Error('CodeGen: "try" without "catch" and "finally"');
      const node = new Try;
      this._blockNode(node);
      this.code(tryBody);
      if (catchCode) {
        const error = this.name("e");
        this._currNode = node.catch = new Catch(error);
        catchCode(error);
      }
      if (finallyCode) {
        this._currNode = node.finally = new Finally;
        this.code(finallyCode);
      }
      return this._endBlockNode(Catch, Finally);
    }
    throw(error) {
      return this._leafNode(new Throw(error));
    }
    block(body, nodeCount) {
      this._blockStarts.push(this._nodes.length);
      if (body)
        this.code(body).endBlock(nodeCount);
      return this;
    }
    endBlock(nodeCount) {
      const len = this._blockStarts.pop();
      if (len === undefined)
        throw new Error("CodeGen: not in self-balancing block");
      const toClose = this._nodes.length - len;
      if (toClose < 0 || nodeCount !== undefined && toClose !== nodeCount) {
        throw new Error(`CodeGen: wrong number of nodes: ${toClose} vs ${nodeCount} expected`);
      }
      this._nodes.length = len;
      return this;
    }
    func(name, args = code_1.nil, async, funcBody) {
      this._blockNode(new Func(name, args, async));
      if (funcBody)
        this.code(funcBody).endFunc();
      return this;
    }
    endFunc() {
      return this._endBlockNode(Func);
    }
    optimize(n = 1) {
      while (n-- > 0) {
        this._root.optimizeNodes();
        this._root.optimizeNames(this._root.names, this._constants);
      }
    }
    _leafNode(node) {
      this._currNode.nodes.push(node);
      return this;
    }
    _blockNode(node) {
      this._currNode.nodes.push(node);
      this._nodes.push(node);
    }
    _endBlockNode(N1, N2) {
      const n = this._currNode;
      if (n instanceof N1 || N2 && n instanceof N2) {
        this._nodes.pop();
        return this;
      }
      throw new Error(`CodeGen: not in block "${N2 ? `${N1.kind}/${N2.kind}` : N1.kind}"`);
    }
    _elseNode(node) {
      const n = this._currNode;
      if (!(n instanceof If)) {
        throw new Error('CodeGen: "else" without "if"');
      }
      this._currNode = n.else = node;
      return this;
    }
    get _root() {
      return this._nodes[0];
    }
    get _currNode() {
      const ns = this._nodes;
      return ns[ns.length - 1];
    }
    set _currNode(node) {
      const ns = this._nodes;
      ns[ns.length - 1] = node;
    }
  }
  exports.CodeGen = CodeGen;
  function addNames(names, from) {
    for (const n in from)
      names[n] = (names[n] || 0) + (from[n] || 0);
    return names;
  }
  function addExprNames(names, from) {
    return from instanceof code_1._CodeOrName ? addNames(names, from.names) : names;
  }
  function optimizeExpr(expr, names, constants) {
    if (expr instanceof code_1.Name)
      return replaceName(expr);
    if (!canOptimize(expr))
      return expr;
    return new code_1._Code(expr._items.reduce((items, c) => {
      if (c instanceof code_1.Name)
        c = replaceName(c);
      if (c instanceof code_1._Code)
        items.push(...c._items);
      else
        items.push(c);
      return items;
    }, []));
    function replaceName(n) {
      const c = constants[n.str];
      if (c === undefined || names[n.str] !== 1)
        return n;
      delete names[n.str];
      return c;
    }
    function canOptimize(e) {
      return e instanceof code_1._Code && e._items.some((c) => c instanceof code_1.Name && names[c.str] === 1 && constants[c.str] !== undefined);
    }
  }
  function subtractNames(names, from) {
    for (const n in from)
      names[n] = (names[n] || 0) - (from[n] || 0);
  }
  function not(x) {
    return typeof x == "boolean" || typeof x == "number" || x === null ? !x : (0, code_1._)`!${par(x)}`;
  }
  exports.not = not;
  var andCode = mappend(exports.operators.AND);
  function and(...args) {
    return args.reduce(andCode);
  }
  exports.and = and;
  var orCode = mappend(exports.operators.OR);
  function or(...args) {
    return args.reduce(orCode);
  }
  exports.or = or;
  function mappend(op) {
    return (x, y) => x === code_1.nil ? y : y === code_1.nil ? x : (0, code_1._)`${par(x)} ${op} ${par(y)}`;
  }
  function par(x) {
    return x instanceof code_1.Name ? x : (0, code_1._)`(${x})`;
  }
});

// node_modules/ajv/dist/compile/util.js
var require_util = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.checkStrictMode = exports.getErrorPath = exports.Type = exports.useFunc = exports.setEvaluated = exports.evaluatedPropsToName = exports.mergeEvaluated = exports.eachItem = exports.unescapeJsonPointer = exports.escapeJsonPointer = exports.escapeFragment = exports.unescapeFragment = exports.schemaRefOrVal = exports.schemaHasRulesButRef = exports.schemaHasRules = exports.checkUnknownRules = exports.alwaysValidSchema = exports.toHash = undefined;
  var codegen_1 = require_codegen();
  var code_1 = require_code();
  function toHash(arr) {
    const hash = {};
    for (const item of arr)
      hash[item] = true;
    return hash;
  }
  exports.toHash = toHash;
  function alwaysValidSchema(it, schema) {
    if (typeof schema == "boolean")
      return schema;
    if (Object.keys(schema).length === 0)
      return true;
    checkUnknownRules(it, schema);
    return !schemaHasRules(schema, it.self.RULES.all);
  }
  exports.alwaysValidSchema = alwaysValidSchema;
  function checkUnknownRules(it, schema = it.schema) {
    const { opts, self } = it;
    if (!opts.strictSchema)
      return;
    if (typeof schema === "boolean")
      return;
    const rules = self.RULES.keywords;
    for (const key in schema) {
      if (!rules[key])
        checkStrictMode(it, `unknown keyword: "${key}"`);
    }
  }
  exports.checkUnknownRules = checkUnknownRules;
  function schemaHasRules(schema, rules) {
    if (typeof schema == "boolean")
      return !schema;
    for (const key in schema)
      if (rules[key])
        return true;
    return false;
  }
  exports.schemaHasRules = schemaHasRules;
  function schemaHasRulesButRef(schema, RULES) {
    if (typeof schema == "boolean")
      return !schema;
    for (const key in schema)
      if (key !== "$ref" && RULES.all[key])
        return true;
    return false;
  }
  exports.schemaHasRulesButRef = schemaHasRulesButRef;
  function schemaRefOrVal({ topSchemaRef, schemaPath }, schema, keyword, $data) {
    if (!$data) {
      if (typeof schema == "number" || typeof schema == "boolean")
        return schema;
      if (typeof schema == "string")
        return (0, codegen_1._)`${schema}`;
    }
    return (0, codegen_1._)`${topSchemaRef}${schemaPath}${(0, codegen_1.getProperty)(keyword)}`;
  }
  exports.schemaRefOrVal = schemaRefOrVal;
  function unescapeFragment(str) {
    return unescapeJsonPointer(decodeURIComponent(str));
  }
  exports.unescapeFragment = unescapeFragment;
  function escapeFragment(str) {
    return encodeURIComponent(escapeJsonPointer(str));
  }
  exports.escapeFragment = escapeFragment;
  function escapeJsonPointer(str) {
    if (typeof str == "number")
      return `${str}`;
    return str.replace(/~/g, "~0").replace(/\//g, "~1");
  }
  exports.escapeJsonPointer = escapeJsonPointer;
  function unescapeJsonPointer(str) {
    return str.replace(/~1/g, "/").replace(/~0/g, "~");
  }
  exports.unescapeJsonPointer = unescapeJsonPointer;
  function eachItem(xs, f) {
    if (Array.isArray(xs)) {
      for (const x of xs)
        f(x);
    } else {
      f(xs);
    }
  }
  exports.eachItem = eachItem;
  function makeMergeEvaluated({ mergeNames, mergeToName, mergeValues, resultToName }) {
    return (gen, from, to, toName) => {
      const res = to === undefined ? from : to instanceof codegen_1.Name ? (from instanceof codegen_1.Name ? mergeNames(gen, from, to) : mergeToName(gen, from, to), to) : from instanceof codegen_1.Name ? (mergeToName(gen, to, from), from) : mergeValues(from, to);
      return toName === codegen_1.Name && !(res instanceof codegen_1.Name) ? resultToName(gen, res) : res;
    };
  }
  exports.mergeEvaluated = {
    props: makeMergeEvaluated({
      mergeNames: (gen, from, to) => gen.if((0, codegen_1._)`${to} !== true && ${from} !== undefined`, () => {
        gen.if((0, codegen_1._)`${from} === true`, () => gen.assign(to, true), () => gen.assign(to, (0, codegen_1._)`${to} || {}`).code((0, codegen_1._)`Object.assign(${to}, ${from})`));
      }),
      mergeToName: (gen, from, to) => gen.if((0, codegen_1._)`${to} !== true`, () => {
        if (from === true) {
          gen.assign(to, true);
        } else {
          gen.assign(to, (0, codegen_1._)`${to} || {}`);
          setEvaluated(gen, to, from);
        }
      }),
      mergeValues: (from, to) => from === true ? true : { ...from, ...to },
      resultToName: evaluatedPropsToName
    }),
    items: makeMergeEvaluated({
      mergeNames: (gen, from, to) => gen.if((0, codegen_1._)`${to} !== true && ${from} !== undefined`, () => gen.assign(to, (0, codegen_1._)`${from} === true ? true : ${to} > ${from} ? ${to} : ${from}`)),
      mergeToName: (gen, from, to) => gen.if((0, codegen_1._)`${to} !== true`, () => gen.assign(to, from === true ? true : (0, codegen_1._)`${to} > ${from} ? ${to} : ${from}`)),
      mergeValues: (from, to) => from === true ? true : Math.max(from, to),
      resultToName: (gen, items) => gen.var("items", items)
    })
  };
  function evaluatedPropsToName(gen, ps) {
    if (ps === true)
      return gen.var("props", true);
    const props = gen.var("props", (0, codegen_1._)`{}`);
    if (ps !== undefined)
      setEvaluated(gen, props, ps);
    return props;
  }
  exports.evaluatedPropsToName = evaluatedPropsToName;
  function setEvaluated(gen, props, ps) {
    Object.keys(ps).forEach((p) => gen.assign((0, codegen_1._)`${props}${(0, codegen_1.getProperty)(p)}`, true));
  }
  exports.setEvaluated = setEvaluated;
  var snippets = {};
  function useFunc(gen, f) {
    return gen.scopeValue("func", {
      ref: f,
      code: snippets[f.code] || (snippets[f.code] = new code_1._Code(f.code))
    });
  }
  exports.useFunc = useFunc;
  var Type;
  (function(Type) {
    Type[Type["Num"] = 0] = "Num";
    Type[Type["Str"] = 1] = "Str";
  })(Type || (exports.Type = Type = {}));
  function getErrorPath(dataProp, dataPropType, jsPropertySyntax) {
    if (dataProp instanceof codegen_1.Name) {
      const isNumber = dataPropType === Type.Num;
      return jsPropertySyntax ? isNumber ? (0, codegen_1._)`"[" + ${dataProp} + "]"` : (0, codegen_1._)`"['" + ${dataProp} + "']"` : isNumber ? (0, codegen_1._)`"/" + ${dataProp}` : (0, codegen_1._)`"/" + ${dataProp}.replace(/~/g, "~0").replace(/\\//g, "~1")`;
    }
    return jsPropertySyntax ? (0, codegen_1.getProperty)(dataProp).toString() : "/" + escapeJsonPointer(dataProp);
  }
  exports.getErrorPath = getErrorPath;
  function checkStrictMode(it, msg, mode = it.opts.strictSchema) {
    if (!mode)
      return;
    msg = `strict mode: ${msg}`;
    if (mode === true)
      throw new Error(msg);
    it.self.logger.warn(msg);
  }
  exports.checkStrictMode = checkStrictMode;
});

// node_modules/ajv/dist/compile/names.js
var require_names = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var names = {
    data: new codegen_1.Name("data"),
    valCxt: new codegen_1.Name("valCxt"),
    instancePath: new codegen_1.Name("instancePath"),
    parentData: new codegen_1.Name("parentData"),
    parentDataProperty: new codegen_1.Name("parentDataProperty"),
    rootData: new codegen_1.Name("rootData"),
    dynamicAnchors: new codegen_1.Name("dynamicAnchors"),
    vErrors: new codegen_1.Name("vErrors"),
    errors: new codegen_1.Name("errors"),
    this: new codegen_1.Name("this"),
    self: new codegen_1.Name("self"),
    scope: new codegen_1.Name("scope"),
    json: new codegen_1.Name("json"),
    jsonPos: new codegen_1.Name("jsonPos"),
    jsonLen: new codegen_1.Name("jsonLen"),
    jsonPart: new codegen_1.Name("jsonPart")
  };
  exports.default = names;
});

// node_modules/ajv/dist/compile/errors.js
var require_errors = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.extendErrors = exports.resetErrorsCount = exports.reportExtraError = exports.reportError = exports.keyword$DataError = exports.keywordError = undefined;
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var names_1 = require_names();
  exports.keywordError = {
    message: ({ keyword }) => (0, codegen_1.str)`must pass "${keyword}" keyword validation`
  };
  exports.keyword$DataError = {
    message: ({ keyword, schemaType }) => schemaType ? (0, codegen_1.str)`"${keyword}" keyword must be ${schemaType} ($data)` : (0, codegen_1.str)`"${keyword}" keyword is invalid ($data)`
  };
  function reportError(cxt, error = exports.keywordError, errorPaths, overrideAllErrors) {
    const { it } = cxt;
    const { gen, compositeRule, allErrors } = it;
    const errObj = errorObjectCode(cxt, error, errorPaths);
    if (overrideAllErrors !== null && overrideAllErrors !== undefined ? overrideAllErrors : compositeRule || allErrors) {
      addError(gen, errObj);
    } else {
      returnErrors(it, (0, codegen_1._)`[${errObj}]`);
    }
  }
  exports.reportError = reportError;
  function reportExtraError(cxt, error = exports.keywordError, errorPaths) {
    const { it } = cxt;
    const { gen, compositeRule, allErrors } = it;
    const errObj = errorObjectCode(cxt, error, errorPaths);
    addError(gen, errObj);
    if (!(compositeRule || allErrors)) {
      returnErrors(it, names_1.default.vErrors);
    }
  }
  exports.reportExtraError = reportExtraError;
  function resetErrorsCount(gen, errsCount) {
    gen.assign(names_1.default.errors, errsCount);
    gen.if((0, codegen_1._)`${names_1.default.vErrors} !== null`, () => gen.if(errsCount, () => gen.assign((0, codegen_1._)`${names_1.default.vErrors}.length`, errsCount), () => gen.assign(names_1.default.vErrors, null)));
  }
  exports.resetErrorsCount = resetErrorsCount;
  function extendErrors({ gen, keyword, schemaValue, data, errsCount, it }) {
    if (errsCount === undefined)
      throw new Error("ajv implementation error");
    const err = gen.name("err");
    gen.forRange("i", errsCount, names_1.default.errors, (i) => {
      gen.const(err, (0, codegen_1._)`${names_1.default.vErrors}[${i}]`);
      gen.if((0, codegen_1._)`${err}.instancePath === undefined`, () => gen.assign((0, codegen_1._)`${err}.instancePath`, (0, codegen_1.strConcat)(names_1.default.instancePath, it.errorPath)));
      gen.assign((0, codegen_1._)`${err}.schemaPath`, (0, codegen_1.str)`${it.errSchemaPath}/${keyword}`);
      if (it.opts.verbose) {
        gen.assign((0, codegen_1._)`${err}.schema`, schemaValue);
        gen.assign((0, codegen_1._)`${err}.data`, data);
      }
    });
  }
  exports.extendErrors = extendErrors;
  function addError(gen, errObj) {
    const err = gen.const("err", errObj);
    gen.if((0, codegen_1._)`${names_1.default.vErrors} === null`, () => gen.assign(names_1.default.vErrors, (0, codegen_1._)`[${err}]`), (0, codegen_1._)`${names_1.default.vErrors}.push(${err})`);
    gen.code((0, codegen_1._)`${names_1.default.errors}++`);
  }
  function returnErrors(it, errs) {
    const { gen, validateName, schemaEnv } = it;
    if (schemaEnv.$async) {
      gen.throw((0, codegen_1._)`new ${it.ValidationError}(${errs})`);
    } else {
      gen.assign((0, codegen_1._)`${validateName}.errors`, errs);
      gen.return(false);
    }
  }
  var E = {
    keyword: new codegen_1.Name("keyword"),
    schemaPath: new codegen_1.Name("schemaPath"),
    params: new codegen_1.Name("params"),
    propertyName: new codegen_1.Name("propertyName"),
    message: new codegen_1.Name("message"),
    schema: new codegen_1.Name("schema"),
    parentSchema: new codegen_1.Name("parentSchema")
  };
  function errorObjectCode(cxt, error, errorPaths) {
    const { createErrors } = cxt.it;
    if (createErrors === false)
      return (0, codegen_1._)`{}`;
    return errorObject(cxt, error, errorPaths);
  }
  function errorObject(cxt, error, errorPaths = {}) {
    const { gen, it } = cxt;
    const keyValues = [
      errorInstancePath(it, errorPaths),
      errorSchemaPath(cxt, errorPaths)
    ];
    extraErrorProps(cxt, error, keyValues);
    return gen.object(...keyValues);
  }
  function errorInstancePath({ errorPath }, { instancePath }) {
    const instPath = instancePath ? (0, codegen_1.str)`${errorPath}${(0, util_1.getErrorPath)(instancePath, util_1.Type.Str)}` : errorPath;
    return [names_1.default.instancePath, (0, codegen_1.strConcat)(names_1.default.instancePath, instPath)];
  }
  function errorSchemaPath({ keyword, it: { errSchemaPath } }, { schemaPath, parentSchema }) {
    let schPath = parentSchema ? errSchemaPath : (0, codegen_1.str)`${errSchemaPath}/${keyword}`;
    if (schemaPath) {
      schPath = (0, codegen_1.str)`${schPath}${(0, util_1.getErrorPath)(schemaPath, util_1.Type.Str)}`;
    }
    return [E.schemaPath, schPath];
  }
  function extraErrorProps(cxt, { params, message }, keyValues) {
    const { keyword, data, schemaValue, it } = cxt;
    const { opts, propertyName, topSchemaRef, schemaPath } = it;
    keyValues.push([E.keyword, keyword], [E.params, typeof params == "function" ? params(cxt) : params || (0, codegen_1._)`{}`]);
    if (opts.messages) {
      keyValues.push([E.message, typeof message == "function" ? message(cxt) : message]);
    }
    if (opts.verbose) {
      keyValues.push([E.schema, schemaValue], [E.parentSchema, (0, codegen_1._)`${topSchemaRef}${schemaPath}`], [names_1.default.data, data]);
    }
    if (propertyName)
      keyValues.push([E.propertyName, propertyName]);
  }
});

// node_modules/ajv/dist/compile/validate/boolSchema.js
var require_boolSchema = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.boolOrEmptySchema = exports.topBoolOrEmptySchema = undefined;
  var errors_1 = require_errors();
  var codegen_1 = require_codegen();
  var names_1 = require_names();
  var boolError = {
    message: "boolean schema is false"
  };
  function topBoolOrEmptySchema(it) {
    const { gen, schema, validateName } = it;
    if (schema === false) {
      falseSchemaError(it, false);
    } else if (typeof schema == "object" && schema.$async === true) {
      gen.return(names_1.default.data);
    } else {
      gen.assign((0, codegen_1._)`${validateName}.errors`, null);
      gen.return(true);
    }
  }
  exports.topBoolOrEmptySchema = topBoolOrEmptySchema;
  function boolOrEmptySchema(it, valid) {
    const { gen, schema } = it;
    if (schema === false) {
      gen.var(valid, false);
      falseSchemaError(it);
    } else {
      gen.var(valid, true);
    }
  }
  exports.boolOrEmptySchema = boolOrEmptySchema;
  function falseSchemaError(it, overrideAllErrors) {
    const { gen, data } = it;
    const cxt = {
      gen,
      keyword: "false schema",
      data,
      schema: false,
      schemaCode: false,
      schemaValue: false,
      params: {},
      it
    };
    (0, errors_1.reportError)(cxt, boolError, undefined, overrideAllErrors);
  }
});

// node_modules/ajv/dist/compile/rules.js
var require_rules = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.getRules = exports.isJSONType = undefined;
  var _jsonTypes = ["string", "number", "integer", "boolean", "null", "object", "array"];
  var jsonTypes = new Set(_jsonTypes);
  function isJSONType(x) {
    return typeof x == "string" && jsonTypes.has(x);
  }
  exports.isJSONType = isJSONType;
  function getRules() {
    const groups = {
      number: { type: "number", rules: [] },
      string: { type: "string", rules: [] },
      array: { type: "array", rules: [] },
      object: { type: "object", rules: [] }
    };
    return {
      types: { ...groups, integer: true, boolean: true, null: true },
      rules: [{ rules: [] }, groups.number, groups.string, groups.array, groups.object],
      post: { rules: [] },
      all: {},
      keywords: {}
    };
  }
  exports.getRules = getRules;
});

// node_modules/ajv/dist/compile/validate/applicability.js
var require_applicability = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.shouldUseRule = exports.shouldUseGroup = exports.schemaHasRulesForType = undefined;
  function schemaHasRulesForType({ schema, self }, type) {
    const group = self.RULES.types[type];
    return group && group !== true && shouldUseGroup(schema, group);
  }
  exports.schemaHasRulesForType = schemaHasRulesForType;
  function shouldUseGroup(schema, group) {
    return group.rules.some((rule) => shouldUseRule(schema, rule));
  }
  exports.shouldUseGroup = shouldUseGroup;
  function shouldUseRule(schema, rule) {
    var _a;
    return schema[rule.keyword] !== undefined || ((_a = rule.definition.implements) === null || _a === undefined ? undefined : _a.some((kwd) => schema[kwd] !== undefined));
  }
  exports.shouldUseRule = shouldUseRule;
});

// node_modules/ajv/dist/compile/validate/dataType.js
var require_dataType = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.reportTypeError = exports.checkDataTypes = exports.checkDataType = exports.coerceAndCheckDataType = exports.getJSONTypes = exports.getSchemaTypes = exports.DataType = undefined;
  var rules_1 = require_rules();
  var applicability_1 = require_applicability();
  var errors_1 = require_errors();
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var DataType;
  (function(DataType) {
    DataType[DataType["Correct"] = 0] = "Correct";
    DataType[DataType["Wrong"] = 1] = "Wrong";
  })(DataType || (exports.DataType = DataType = {}));
  function getSchemaTypes(schema) {
    const types = getJSONTypes(schema.type);
    const hasNull = types.includes("null");
    if (hasNull) {
      if (schema.nullable === false)
        throw new Error("type: null contradicts nullable: false");
    } else {
      if (!types.length && schema.nullable !== undefined) {
        throw new Error('"nullable" cannot be used without "type"');
      }
      if (schema.nullable === true)
        types.push("null");
    }
    return types;
  }
  exports.getSchemaTypes = getSchemaTypes;
  function getJSONTypes(ts) {
    const types = Array.isArray(ts) ? ts : ts ? [ts] : [];
    if (types.every(rules_1.isJSONType))
      return types;
    throw new Error("type must be JSONType or JSONType[]: " + types.join(","));
  }
  exports.getJSONTypes = getJSONTypes;
  function coerceAndCheckDataType(it, types) {
    const { gen, data, opts } = it;
    const coerceTo = coerceToTypes(types, opts.coerceTypes);
    const checkTypes = types.length > 0 && !(coerceTo.length === 0 && types.length === 1 && (0, applicability_1.schemaHasRulesForType)(it, types[0]));
    if (checkTypes) {
      const wrongType = checkDataTypes(types, data, opts.strictNumbers, DataType.Wrong);
      gen.if(wrongType, () => {
        if (coerceTo.length)
          coerceData(it, types, coerceTo);
        else
          reportTypeError(it);
      });
    }
    return checkTypes;
  }
  exports.coerceAndCheckDataType = coerceAndCheckDataType;
  var COERCIBLE = new Set(["string", "number", "integer", "boolean", "null"]);
  function coerceToTypes(types, coerceTypes) {
    return coerceTypes ? types.filter((t) => COERCIBLE.has(t) || coerceTypes === "array" && t === "array") : [];
  }
  function coerceData(it, types, coerceTo) {
    const { gen, data, opts } = it;
    const dataType = gen.let("dataType", (0, codegen_1._)`typeof ${data}`);
    const coerced = gen.let("coerced", (0, codegen_1._)`undefined`);
    if (opts.coerceTypes === "array") {
      gen.if((0, codegen_1._)`${dataType} == 'object' && Array.isArray(${data}) && ${data}.length == 1`, () => gen.assign(data, (0, codegen_1._)`${data}[0]`).assign(dataType, (0, codegen_1._)`typeof ${data}`).if(checkDataTypes(types, data, opts.strictNumbers), () => gen.assign(coerced, data)));
    }
    gen.if((0, codegen_1._)`${coerced} !== undefined`);
    for (const t of coerceTo) {
      if (COERCIBLE.has(t) || t === "array" && opts.coerceTypes === "array") {
        coerceSpecificType(t);
      }
    }
    gen.else();
    reportTypeError(it);
    gen.endIf();
    gen.if((0, codegen_1._)`${coerced} !== undefined`, () => {
      gen.assign(data, coerced);
      assignParentData(it, coerced);
    });
    function coerceSpecificType(t) {
      switch (t) {
        case "string":
          gen.elseIf((0, codegen_1._)`${dataType} == "number" || ${dataType} == "boolean"`).assign(coerced, (0, codegen_1._)`"" + ${data}`).elseIf((0, codegen_1._)`${data} === null`).assign(coerced, (0, codegen_1._)`""`);
          return;
        case "number":
          gen.elseIf((0, codegen_1._)`${dataType} == "boolean" || ${data} === null
              || (${dataType} == "string" && ${data} && ${data} == +${data})`).assign(coerced, (0, codegen_1._)`+${data}`);
          return;
        case "integer":
          gen.elseIf((0, codegen_1._)`${dataType} === "boolean" || ${data} === null
              || (${dataType} === "string" && ${data} && ${data} == +${data} && !(${data} % 1))`).assign(coerced, (0, codegen_1._)`+${data}`);
          return;
        case "boolean":
          gen.elseIf((0, codegen_1._)`${data} === "false" || ${data} === 0 || ${data} === null`).assign(coerced, false).elseIf((0, codegen_1._)`${data} === "true" || ${data} === 1`).assign(coerced, true);
          return;
        case "null":
          gen.elseIf((0, codegen_1._)`${data} === "" || ${data} === 0 || ${data} === false`);
          gen.assign(coerced, null);
          return;
        case "array":
          gen.elseIf((0, codegen_1._)`${dataType} === "string" || ${dataType} === "number"
              || ${dataType} === "boolean" || ${data} === null`).assign(coerced, (0, codegen_1._)`[${data}]`);
      }
    }
  }
  function assignParentData({ gen, parentData, parentDataProperty }, expr) {
    gen.if((0, codegen_1._)`${parentData} !== undefined`, () => gen.assign((0, codegen_1._)`${parentData}[${parentDataProperty}]`, expr));
  }
  function checkDataType(dataType, data, strictNums, correct = DataType.Correct) {
    const EQ = correct === DataType.Correct ? codegen_1.operators.EQ : codegen_1.operators.NEQ;
    let cond;
    switch (dataType) {
      case "null":
        return (0, codegen_1._)`${data} ${EQ} null`;
      case "array":
        cond = (0, codegen_1._)`Array.isArray(${data})`;
        break;
      case "object":
        cond = (0, codegen_1._)`${data} && typeof ${data} == "object" && !Array.isArray(${data})`;
        break;
      case "integer":
        cond = numCond((0, codegen_1._)`!(${data} % 1) && !isNaN(${data})`);
        break;
      case "number":
        cond = numCond();
        break;
      default:
        return (0, codegen_1._)`typeof ${data} ${EQ} ${dataType}`;
    }
    return correct === DataType.Correct ? cond : (0, codegen_1.not)(cond);
    function numCond(_cond = codegen_1.nil) {
      return (0, codegen_1.and)((0, codegen_1._)`typeof ${data} == "number"`, _cond, strictNums ? (0, codegen_1._)`isFinite(${data})` : codegen_1.nil);
    }
  }
  exports.checkDataType = checkDataType;
  function checkDataTypes(dataTypes, data, strictNums, correct) {
    if (dataTypes.length === 1) {
      return checkDataType(dataTypes[0], data, strictNums, correct);
    }
    let cond;
    const types = (0, util_1.toHash)(dataTypes);
    if (types.array && types.object) {
      const notObj = (0, codegen_1._)`typeof ${data} != "object"`;
      cond = types.null ? notObj : (0, codegen_1._)`!${data} || ${notObj}`;
      delete types.null;
      delete types.array;
      delete types.object;
    } else {
      cond = codegen_1.nil;
    }
    if (types.number)
      delete types.integer;
    for (const t in types)
      cond = (0, codegen_1.and)(cond, checkDataType(t, data, strictNums, correct));
    return cond;
  }
  exports.checkDataTypes = checkDataTypes;
  var typeError = {
    message: ({ schema }) => `must be ${schema}`,
    params: ({ schema, schemaValue }) => typeof schema == "string" ? (0, codegen_1._)`{type: ${schema}}` : (0, codegen_1._)`{type: ${schemaValue}}`
  };
  function reportTypeError(it) {
    const cxt = getTypeErrorContext(it);
    (0, errors_1.reportError)(cxt, typeError);
  }
  exports.reportTypeError = reportTypeError;
  function getTypeErrorContext(it) {
    const { gen, data, schema } = it;
    const schemaCode = (0, util_1.schemaRefOrVal)(it, schema, "type");
    return {
      gen,
      keyword: "type",
      data,
      schema: schema.type,
      schemaCode,
      schemaValue: schemaCode,
      parentSchema: schema,
      params: {},
      it
    };
  }
});

// node_modules/ajv/dist/compile/validate/defaults.js
var require_defaults = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.assignDefaults = undefined;
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  function assignDefaults(it, ty) {
    const { properties, items } = it.schema;
    if (ty === "object" && properties) {
      for (const key in properties) {
        assignDefault(it, key, properties[key].default);
      }
    } else if (ty === "array" && Array.isArray(items)) {
      items.forEach((sch, i) => assignDefault(it, i, sch.default));
    }
  }
  exports.assignDefaults = assignDefaults;
  function assignDefault(it, prop, defaultValue) {
    const { gen, compositeRule, data, opts } = it;
    if (defaultValue === undefined)
      return;
    const childData = (0, codegen_1._)`${data}${(0, codegen_1.getProperty)(prop)}`;
    if (compositeRule) {
      (0, util_1.checkStrictMode)(it, `default is ignored for: ${childData}`);
      return;
    }
    let condition = (0, codegen_1._)`${childData} === undefined`;
    if (opts.useDefaults === "empty") {
      condition = (0, codegen_1._)`${condition} || ${childData} === null || ${childData} === ""`;
    }
    gen.if(condition, (0, codegen_1._)`${childData} = ${(0, codegen_1.stringify)(defaultValue)}`);
  }
});

// node_modules/ajv/dist/vocabularies/code.js
var require_code2 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.validateUnion = exports.validateArray = exports.usePattern = exports.callValidateCode = exports.schemaProperties = exports.allSchemaProperties = exports.noPropertyInData = exports.propertyInData = exports.isOwnProperty = exports.hasPropFunc = exports.reportMissingProp = exports.checkMissingProp = exports.checkReportMissingProp = undefined;
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var names_1 = require_names();
  var util_2 = require_util();
  function checkReportMissingProp(cxt, prop) {
    const { gen, data, it } = cxt;
    gen.if(noPropertyInData(gen, data, prop, it.opts.ownProperties), () => {
      cxt.setParams({ missingProperty: (0, codegen_1._)`${prop}` }, true);
      cxt.error();
    });
  }
  exports.checkReportMissingProp = checkReportMissingProp;
  function checkMissingProp({ gen, data, it: { opts } }, properties, missing) {
    return (0, codegen_1.or)(...properties.map((prop) => (0, codegen_1.and)(noPropertyInData(gen, data, prop, opts.ownProperties), (0, codegen_1._)`${missing} = ${prop}`)));
  }
  exports.checkMissingProp = checkMissingProp;
  function reportMissingProp(cxt, missing) {
    cxt.setParams({ missingProperty: missing }, true);
    cxt.error();
  }
  exports.reportMissingProp = reportMissingProp;
  function hasPropFunc(gen) {
    return gen.scopeValue("func", {
      ref: Object.prototype.hasOwnProperty,
      code: (0, codegen_1._)`Object.prototype.hasOwnProperty`
    });
  }
  exports.hasPropFunc = hasPropFunc;
  function isOwnProperty(gen, data, property) {
    return (0, codegen_1._)`${hasPropFunc(gen)}.call(${data}, ${property})`;
  }
  exports.isOwnProperty = isOwnProperty;
  function propertyInData(gen, data, property, ownProperties) {
    const cond = (0, codegen_1._)`${data}${(0, codegen_1.getProperty)(property)} !== undefined`;
    return ownProperties ? (0, codegen_1._)`${cond} && ${isOwnProperty(gen, data, property)}` : cond;
  }
  exports.propertyInData = propertyInData;
  function noPropertyInData(gen, data, property, ownProperties) {
    const cond = (0, codegen_1._)`${data}${(0, codegen_1.getProperty)(property)} === undefined`;
    return ownProperties ? (0, codegen_1.or)(cond, (0, codegen_1.not)(isOwnProperty(gen, data, property))) : cond;
  }
  exports.noPropertyInData = noPropertyInData;
  function allSchemaProperties(schemaMap) {
    return schemaMap ? Object.keys(schemaMap).filter((p) => p !== "__proto__") : [];
  }
  exports.allSchemaProperties = allSchemaProperties;
  function schemaProperties(it, schemaMap) {
    return allSchemaProperties(schemaMap).filter((p) => !(0, util_1.alwaysValidSchema)(it, schemaMap[p]));
  }
  exports.schemaProperties = schemaProperties;
  function callValidateCode({ schemaCode, data, it: { gen, topSchemaRef, schemaPath, errorPath }, it }, func, context, passSchema) {
    const dataAndSchema = passSchema ? (0, codegen_1._)`${schemaCode}, ${data}, ${topSchemaRef}${schemaPath}` : data;
    const valCxt = [
      [names_1.default.instancePath, (0, codegen_1.strConcat)(names_1.default.instancePath, errorPath)],
      [names_1.default.parentData, it.parentData],
      [names_1.default.parentDataProperty, it.parentDataProperty],
      [names_1.default.rootData, names_1.default.rootData]
    ];
    if (it.opts.dynamicRef)
      valCxt.push([names_1.default.dynamicAnchors, names_1.default.dynamicAnchors]);
    const args = (0, codegen_1._)`${dataAndSchema}, ${gen.object(...valCxt)}`;
    return context !== codegen_1.nil ? (0, codegen_1._)`${func}.call(${context}, ${args})` : (0, codegen_1._)`${func}(${args})`;
  }
  exports.callValidateCode = callValidateCode;
  var newRegExp = (0, codegen_1._)`new RegExp`;
  function usePattern({ gen, it: { opts } }, pattern) {
    const u = opts.unicodeRegExp ? "u" : "";
    const { regExp } = opts.code;
    const rx = regExp(pattern, u);
    return gen.scopeValue("pattern", {
      key: rx.toString(),
      ref: rx,
      code: (0, codegen_1._)`${regExp.code === "new RegExp" ? newRegExp : (0, util_2.useFunc)(gen, regExp)}(${pattern}, ${u})`
    });
  }
  exports.usePattern = usePattern;
  function validateArray(cxt) {
    const { gen, data, keyword, it } = cxt;
    const valid = gen.name("valid");
    if (it.allErrors) {
      const validArr = gen.let("valid", true);
      validateItems(() => gen.assign(validArr, false));
      return validArr;
    }
    gen.var(valid, true);
    validateItems(() => gen.break());
    return valid;
    function validateItems(notValid) {
      const len = gen.const("len", (0, codegen_1._)`${data}.length`);
      gen.forRange("i", 0, len, (i) => {
        cxt.subschema({
          keyword,
          dataProp: i,
          dataPropType: util_1.Type.Num
        }, valid);
        gen.if((0, codegen_1.not)(valid), notValid);
      });
    }
  }
  exports.validateArray = validateArray;
  function validateUnion(cxt) {
    const { gen, schema, keyword, it } = cxt;
    if (!Array.isArray(schema))
      throw new Error("ajv implementation error");
    const alwaysValid = schema.some((sch) => (0, util_1.alwaysValidSchema)(it, sch));
    if (alwaysValid && !it.opts.unevaluated)
      return;
    const valid = gen.let("valid", false);
    const schValid = gen.name("_valid");
    gen.block(() => schema.forEach((_sch, i) => {
      const schCxt = cxt.subschema({
        keyword,
        schemaProp: i,
        compositeRule: true
      }, schValid);
      gen.assign(valid, (0, codegen_1._)`${valid} || ${schValid}`);
      const merged = cxt.mergeValidEvaluated(schCxt, schValid);
      if (!merged)
        gen.if((0, codegen_1.not)(valid));
    }));
    cxt.result(valid, () => cxt.reset(), () => cxt.error(true));
  }
  exports.validateUnion = validateUnion;
});

// node_modules/ajv/dist/compile/validate/keyword.js
var require_keyword = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.validateKeywordUsage = exports.validSchemaType = exports.funcKeywordCode = exports.macroKeywordCode = undefined;
  var codegen_1 = require_codegen();
  var names_1 = require_names();
  var code_1 = require_code2();
  var errors_1 = require_errors();
  function macroKeywordCode(cxt, def) {
    const { gen, keyword, schema, parentSchema, it } = cxt;
    const macroSchema = def.macro.call(it.self, schema, parentSchema, it);
    const schemaRef = useKeyword(gen, keyword, macroSchema);
    if (it.opts.validateSchema !== false)
      it.self.validateSchema(macroSchema, true);
    const valid = gen.name("valid");
    cxt.subschema({
      schema: macroSchema,
      schemaPath: codegen_1.nil,
      errSchemaPath: `${it.errSchemaPath}/${keyword}`,
      topSchemaRef: schemaRef,
      compositeRule: true
    }, valid);
    cxt.pass(valid, () => cxt.error(true));
  }
  exports.macroKeywordCode = macroKeywordCode;
  function funcKeywordCode(cxt, def) {
    var _a;
    const { gen, keyword, schema, parentSchema, $data, it } = cxt;
    checkAsyncKeyword(it, def);
    const validate = !$data && def.compile ? def.compile.call(it.self, schema, parentSchema, it) : def.validate;
    const validateRef = useKeyword(gen, keyword, validate);
    const valid = gen.let("valid");
    cxt.block$data(valid, validateKeyword);
    cxt.ok((_a = def.valid) !== null && _a !== undefined ? _a : valid);
    function validateKeyword() {
      if (def.errors === false) {
        assignValid();
        if (def.modifying)
          modifyData(cxt);
        reportErrs(() => cxt.error());
      } else {
        const ruleErrs = def.async ? validateAsync() : validateSync();
        if (def.modifying)
          modifyData(cxt);
        reportErrs(() => addErrs(cxt, ruleErrs));
      }
    }
    function validateAsync() {
      const ruleErrs = gen.let("ruleErrs", null);
      gen.try(() => assignValid((0, codegen_1._)`await `), (e) => gen.assign(valid, false).if((0, codegen_1._)`${e} instanceof ${it.ValidationError}`, () => gen.assign(ruleErrs, (0, codegen_1._)`${e}.errors`), () => gen.throw(e)));
      return ruleErrs;
    }
    function validateSync() {
      const validateErrs = (0, codegen_1._)`${validateRef}.errors`;
      gen.assign(validateErrs, null);
      assignValid(codegen_1.nil);
      return validateErrs;
    }
    function assignValid(_await = def.async ? (0, codegen_1._)`await ` : codegen_1.nil) {
      const passCxt = it.opts.passContext ? names_1.default.this : names_1.default.self;
      const passSchema = !(("compile" in def) && !$data || def.schema === false);
      gen.assign(valid, (0, codegen_1._)`${_await}${(0, code_1.callValidateCode)(cxt, validateRef, passCxt, passSchema)}`, def.modifying);
    }
    function reportErrs(errors) {
      var _a;
      gen.if((0, codegen_1.not)((_a = def.valid) !== null && _a !== undefined ? _a : valid), errors);
    }
  }
  exports.funcKeywordCode = funcKeywordCode;
  function modifyData(cxt) {
    const { gen, data, it } = cxt;
    gen.if(it.parentData, () => gen.assign(data, (0, codegen_1._)`${it.parentData}[${it.parentDataProperty}]`));
  }
  function addErrs(cxt, errs) {
    const { gen } = cxt;
    gen.if((0, codegen_1._)`Array.isArray(${errs})`, () => {
      gen.assign(names_1.default.vErrors, (0, codegen_1._)`${names_1.default.vErrors} === null ? ${errs} : ${names_1.default.vErrors}.concat(${errs})`).assign(names_1.default.errors, (0, codegen_1._)`${names_1.default.vErrors}.length`);
      (0, errors_1.extendErrors)(cxt);
    }, () => cxt.error());
  }
  function checkAsyncKeyword({ schemaEnv }, def) {
    if (def.async && !schemaEnv.$async)
      throw new Error("async keyword in sync schema");
  }
  function useKeyword(gen, keyword, result) {
    if (result === undefined)
      throw new Error(`keyword "${keyword}" failed to compile`);
    return gen.scopeValue("keyword", typeof result == "function" ? { ref: result } : { ref: result, code: (0, codegen_1.stringify)(result) });
  }
  function validSchemaType(schema, schemaType, allowUndefined = false) {
    return !schemaType.length || schemaType.some((st) => st === "array" ? Array.isArray(schema) : st === "object" ? schema && typeof schema == "object" && !Array.isArray(schema) : typeof schema == st || allowUndefined && typeof schema == "undefined");
  }
  exports.validSchemaType = validSchemaType;
  function validateKeywordUsage({ schema, opts, self, errSchemaPath }, def, keyword) {
    if (Array.isArray(def.keyword) ? !def.keyword.includes(keyword) : def.keyword !== keyword) {
      throw new Error("ajv implementation error");
    }
    const deps = def.dependencies;
    if (deps === null || deps === undefined ? undefined : deps.some((kwd) => !Object.prototype.hasOwnProperty.call(schema, kwd))) {
      throw new Error(`parent schema must have dependencies of ${keyword}: ${deps.join(",")}`);
    }
    if (def.validateSchema) {
      const valid = def.validateSchema(schema[keyword]);
      if (!valid) {
        const msg = `keyword "${keyword}" value is invalid at path "${errSchemaPath}": ` + self.errorsText(def.validateSchema.errors);
        if (opts.validateSchema === "log")
          self.logger.error(msg);
        else
          throw new Error(msg);
      }
    }
  }
  exports.validateKeywordUsage = validateKeywordUsage;
});

// node_modules/ajv/dist/compile/validate/subschema.js
var require_subschema = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.extendSubschemaMode = exports.extendSubschemaData = exports.getSubschema = undefined;
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  function getSubschema(it, { keyword, schemaProp, schema, schemaPath, errSchemaPath, topSchemaRef }) {
    if (keyword !== undefined && schema !== undefined) {
      throw new Error('both "keyword" and "schema" passed, only one allowed');
    }
    if (keyword !== undefined) {
      const sch = it.schema[keyword];
      return schemaProp === undefined ? {
        schema: sch,
        schemaPath: (0, codegen_1._)`${it.schemaPath}${(0, codegen_1.getProperty)(keyword)}`,
        errSchemaPath: `${it.errSchemaPath}/${keyword}`
      } : {
        schema: sch[schemaProp],
        schemaPath: (0, codegen_1._)`${it.schemaPath}${(0, codegen_1.getProperty)(keyword)}${(0, codegen_1.getProperty)(schemaProp)}`,
        errSchemaPath: `${it.errSchemaPath}/${keyword}/${(0, util_1.escapeFragment)(schemaProp)}`
      };
    }
    if (schema !== undefined) {
      if (schemaPath === undefined || errSchemaPath === undefined || topSchemaRef === undefined) {
        throw new Error('"schemaPath", "errSchemaPath" and "topSchemaRef" are required with "schema"');
      }
      return {
        schema,
        schemaPath,
        topSchemaRef,
        errSchemaPath
      };
    }
    throw new Error('either "keyword" or "schema" must be passed');
  }
  exports.getSubschema = getSubschema;
  function extendSubschemaData(subschema, it, { dataProp, dataPropType: dpType, data, dataTypes, propertyName }) {
    if (data !== undefined && dataProp !== undefined) {
      throw new Error('both "data" and "dataProp" passed, only one allowed');
    }
    const { gen } = it;
    if (dataProp !== undefined) {
      const { errorPath, dataPathArr, opts } = it;
      const nextData = gen.let("data", (0, codegen_1._)`${it.data}${(0, codegen_1.getProperty)(dataProp)}`, true);
      dataContextProps(nextData);
      subschema.errorPath = (0, codegen_1.str)`${errorPath}${(0, util_1.getErrorPath)(dataProp, dpType, opts.jsPropertySyntax)}`;
      subschema.parentDataProperty = (0, codegen_1._)`${dataProp}`;
      subschema.dataPathArr = [...dataPathArr, subschema.parentDataProperty];
    }
    if (data !== undefined) {
      const nextData = data instanceof codegen_1.Name ? data : gen.let("data", data, true);
      dataContextProps(nextData);
      if (propertyName !== undefined)
        subschema.propertyName = propertyName;
    }
    if (dataTypes)
      subschema.dataTypes = dataTypes;
    function dataContextProps(_nextData) {
      subschema.data = _nextData;
      subschema.dataLevel = it.dataLevel + 1;
      subschema.dataTypes = [];
      it.definedProperties = new Set;
      subschema.parentData = it.data;
      subschema.dataNames = [...it.dataNames, _nextData];
    }
  }
  exports.extendSubschemaData = extendSubschemaData;
  function extendSubschemaMode(subschema, { jtdDiscriminator, jtdMetadata, compositeRule, createErrors, allErrors }) {
    if (compositeRule !== undefined)
      subschema.compositeRule = compositeRule;
    if (createErrors !== undefined)
      subschema.createErrors = createErrors;
    if (allErrors !== undefined)
      subschema.allErrors = allErrors;
    subschema.jtdDiscriminator = jtdDiscriminator;
    subschema.jtdMetadata = jtdMetadata;
  }
  exports.extendSubschemaMode = extendSubschemaMode;
});

// node_modules/fast-deep-equal/index.js
var require_fast_deep_equal = __commonJS(function(exports, module) {
  module.exports = function equal(a, b) {
    if (a === b)
      return true;
    if (a && b && typeof a == "object" && typeof b == "object") {
      if (a.constructor !== b.constructor)
        return false;
      var length, i, keys;
      if (Array.isArray(a)) {
        length = a.length;
        if (length != b.length)
          return false;
        for (i = length;i-- !== 0; )
          if (!equal(a[i], b[i]))
            return false;
        return true;
      }
      if (a.constructor === RegExp)
        return a.source === b.source && a.flags === b.flags;
      if (a.valueOf !== Object.prototype.valueOf)
        return a.valueOf() === b.valueOf();
      if (a.toString !== Object.prototype.toString)
        return a.toString() === b.toString();
      keys = Object.keys(a);
      length = keys.length;
      if (length !== Object.keys(b).length)
        return false;
      for (i = length;i-- !== 0; )
        if (!Object.prototype.hasOwnProperty.call(b, keys[i]))
          return false;
      for (i = length;i-- !== 0; ) {
        var key = keys[i];
        if (!equal(a[key], b[key]))
          return false;
      }
      return true;
    }
    return a !== a && b !== b;
  };
});

// node_modules/json-schema-traverse/index.js
var require_json_schema_traverse = __commonJS(function(exports, module) {
  var traverse = module.exports = function(schema, opts, cb) {
    if (typeof opts == "function") {
      cb = opts;
      opts = {};
    }
    cb = opts.cb || cb;
    var pre = typeof cb == "function" ? cb : cb.pre || function() {};
    var post = cb.post || function() {};
    _traverse(opts, pre, post, schema, "", schema);
  };
  traverse.keywords = {
    additionalItems: true,
    items: true,
    contains: true,
    additionalProperties: true,
    propertyNames: true,
    not: true,
    if: true,
    then: true,
    else: true
  };
  traverse.arrayKeywords = {
    items: true,
    allOf: true,
    anyOf: true,
    oneOf: true
  };
  traverse.propsKeywords = {
    $defs: true,
    definitions: true,
    properties: true,
    patternProperties: true,
    dependencies: true
  };
  traverse.skipKeywords = {
    default: true,
    enum: true,
    const: true,
    required: true,
    maximum: true,
    minimum: true,
    exclusiveMaximum: true,
    exclusiveMinimum: true,
    multipleOf: true,
    maxLength: true,
    minLength: true,
    pattern: true,
    format: true,
    maxItems: true,
    minItems: true,
    uniqueItems: true,
    maxProperties: true,
    minProperties: true
  };
  function _traverse(opts, pre, post, schema, jsonPtr, rootSchema, parentJsonPtr, parentKeyword, parentSchema, keyIndex) {
    if (schema && typeof schema == "object" && !Array.isArray(schema)) {
      pre(schema, jsonPtr, rootSchema, parentJsonPtr, parentKeyword, parentSchema, keyIndex);
      for (var key in schema) {
        var sch = schema[key];
        if (Array.isArray(sch)) {
          if (key in traverse.arrayKeywords) {
            for (var i = 0;i < sch.length; i++)
              _traverse(opts, pre, post, sch[i], jsonPtr + "/" + key + "/" + i, rootSchema, jsonPtr, key, schema, i);
          }
        } else if (key in traverse.propsKeywords) {
          if (sch && typeof sch == "object") {
            for (var prop in sch)
              _traverse(opts, pre, post, sch[prop], jsonPtr + "/" + key + "/" + escapeJsonPtr(prop), rootSchema, jsonPtr, key, schema, prop);
          }
        } else if (key in traverse.keywords || opts.allKeys && !(key in traverse.skipKeywords)) {
          _traverse(opts, pre, post, sch, jsonPtr + "/" + key, rootSchema, jsonPtr, key, schema);
        }
      }
      post(schema, jsonPtr, rootSchema, parentJsonPtr, parentKeyword, parentSchema, keyIndex);
    }
  }
  function escapeJsonPtr(str) {
    return str.replace(/~/g, "~0").replace(/\//g, "~1");
  }
});

// node_modules/ajv/dist/compile/resolve.js
var require_resolve = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.getSchemaRefs = exports.resolveUrl = exports.normalizeId = exports._getFullPath = exports.getFullPath = exports.inlineRef = undefined;
  var util_1 = require_util();
  var equal = require_fast_deep_equal();
  var traverse = require_json_schema_traverse();
  var SIMPLE_INLINED = new Set([
    "type",
    "format",
    "pattern",
    "maxLength",
    "minLength",
    "maxProperties",
    "minProperties",
    "maxItems",
    "minItems",
    "maximum",
    "minimum",
    "uniqueItems",
    "multipleOf",
    "required",
    "enum",
    "const"
  ]);
  function inlineRef(schema, limit = true) {
    if (typeof schema == "boolean")
      return true;
    if (limit === true)
      return !hasRef(schema);
    if (!limit)
      return false;
    return countKeys(schema) <= limit;
  }
  exports.inlineRef = inlineRef;
  var REF_KEYWORDS = new Set([
    "$ref",
    "$recursiveRef",
    "$recursiveAnchor",
    "$dynamicRef",
    "$dynamicAnchor"
  ]);
  function hasRef(schema) {
    for (const key in schema) {
      if (REF_KEYWORDS.has(key))
        return true;
      const sch = schema[key];
      if (Array.isArray(sch) && sch.some(hasRef))
        return true;
      if (typeof sch == "object" && hasRef(sch))
        return true;
    }
    return false;
  }
  function countKeys(schema) {
    let count = 0;
    for (const key in schema) {
      if (key === "$ref")
        return Infinity;
      count++;
      if (SIMPLE_INLINED.has(key))
        continue;
      if (typeof schema[key] == "object") {
        (0, util_1.eachItem)(schema[key], (sch) => count += countKeys(sch));
      }
      if (count === Infinity)
        return Infinity;
    }
    return count;
  }
  function getFullPath(resolver, id = "", normalize) {
    if (normalize !== false)
      id = normalizeId(id);
    const p = resolver.parse(id);
    return _getFullPath(resolver, p);
  }
  exports.getFullPath = getFullPath;
  function _getFullPath(resolver, p) {
    const serialized = resolver.serialize(p);
    return serialized.split("#")[0] + "#";
  }
  exports._getFullPath = _getFullPath;
  var TRAILING_SLASH_HASH = /#\/?$/;
  function normalizeId(id) {
    return id ? id.replace(TRAILING_SLASH_HASH, "") : "";
  }
  exports.normalizeId = normalizeId;
  function resolveUrl(resolver, baseId, id) {
    id = normalizeId(id);
    return resolver.resolve(baseId, id);
  }
  exports.resolveUrl = resolveUrl;
  var ANCHOR = /^[a-z_][-a-z0-9._]*$/i;
  function getSchemaRefs(schema, baseId) {
    if (typeof schema == "boolean")
      return {};
    const { schemaId, uriResolver } = this.opts;
    const schId = normalizeId(schema[schemaId] || baseId);
    const baseIds = { "": schId };
    const pathPrefix = getFullPath(uriResolver, schId, false);
    const localRefs = {};
    const schemaRefs = new Set;
    traverse(schema, { allKeys: true }, (sch, jsonPtr, _, parentJsonPtr) => {
      if (parentJsonPtr === undefined)
        return;
      const fullPath = pathPrefix + jsonPtr;
      let innerBaseId = baseIds[parentJsonPtr];
      if (typeof sch[schemaId] == "string")
        innerBaseId = addRef.call(this, sch[schemaId]);
      addAnchor.call(this, sch.$anchor);
      addAnchor.call(this, sch.$dynamicAnchor);
      baseIds[jsonPtr] = innerBaseId;
      function addRef(ref) {
        const _resolve = this.opts.uriResolver.resolve;
        ref = normalizeId(innerBaseId ? _resolve(innerBaseId, ref) : ref);
        if (schemaRefs.has(ref))
          throw ambiguos(ref);
        schemaRefs.add(ref);
        let schOrRef = this.refs[ref];
        if (typeof schOrRef == "string")
          schOrRef = this.refs[schOrRef];
        if (typeof schOrRef == "object") {
          checkAmbiguosRef(sch, schOrRef.schema, ref);
        } else if (ref !== normalizeId(fullPath)) {
          if (ref[0] === "#") {
            checkAmbiguosRef(sch, localRefs[ref], ref);
            localRefs[ref] = sch;
          } else {
            this.refs[ref] = fullPath;
          }
        }
        return ref;
      }
      function addAnchor(anchor) {
        if (typeof anchor == "string") {
          if (!ANCHOR.test(anchor))
            throw new Error(`invalid anchor "${anchor}"`);
          addRef.call(this, `#${anchor}`);
        }
      }
    });
    return localRefs;
    function checkAmbiguosRef(sch1, sch2, ref) {
      if (sch2 !== undefined && !equal(sch1, sch2))
        throw ambiguos(ref);
    }
    function ambiguos(ref) {
      return new Error(`reference "${ref}" resolves to more than one schema`);
    }
  }
  exports.getSchemaRefs = getSchemaRefs;
});

// node_modules/ajv/dist/compile/validate/index.js
var require_validate = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.getData = exports.KeywordCxt = exports.validateFunctionCode = undefined;
  var boolSchema_1 = require_boolSchema();
  var dataType_1 = require_dataType();
  var applicability_1 = require_applicability();
  var dataType_2 = require_dataType();
  var defaults_1 = require_defaults();
  var keyword_1 = require_keyword();
  var subschema_1 = require_subschema();
  var codegen_1 = require_codegen();
  var names_1 = require_names();
  var resolve_1 = require_resolve();
  var util_1 = require_util();
  var errors_1 = require_errors();
  function validateFunctionCode(it) {
    if (isSchemaObj(it)) {
      checkKeywords(it);
      if (schemaCxtHasRules(it)) {
        topSchemaObjCode(it);
        return;
      }
    }
    validateFunction(it, () => (0, boolSchema_1.topBoolOrEmptySchema)(it));
  }
  exports.validateFunctionCode = validateFunctionCode;
  function validateFunction({ gen, validateName, schema, schemaEnv, opts }, body) {
    if (opts.code.es5) {
      gen.func(validateName, (0, codegen_1._)`${names_1.default.data}, ${names_1.default.valCxt}`, schemaEnv.$async, () => {
        gen.code((0, codegen_1._)`"use strict"; ${funcSourceUrl(schema, opts)}`);
        destructureValCxtES5(gen, opts);
        gen.code(body);
      });
    } else {
      gen.func(validateName, (0, codegen_1._)`${names_1.default.data}, ${destructureValCxt(opts)}`, schemaEnv.$async, () => gen.code(funcSourceUrl(schema, opts)).code(body));
    }
  }
  function destructureValCxt(opts) {
    return (0, codegen_1._)`{${names_1.default.instancePath}="", ${names_1.default.parentData}, ${names_1.default.parentDataProperty}, ${names_1.default.rootData}=${names_1.default.data}${opts.dynamicRef ? (0, codegen_1._)`, ${names_1.default.dynamicAnchors}={}` : codegen_1.nil}}={}`;
  }
  function destructureValCxtES5(gen, opts) {
    gen.if(names_1.default.valCxt, () => {
      gen.var(names_1.default.instancePath, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.instancePath}`);
      gen.var(names_1.default.parentData, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.parentData}`);
      gen.var(names_1.default.parentDataProperty, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.parentDataProperty}`);
      gen.var(names_1.default.rootData, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.rootData}`);
      if (opts.dynamicRef)
        gen.var(names_1.default.dynamicAnchors, (0, codegen_1._)`${names_1.default.valCxt}.${names_1.default.dynamicAnchors}`);
    }, () => {
      gen.var(names_1.default.instancePath, (0, codegen_1._)`""`);
      gen.var(names_1.default.parentData, (0, codegen_1._)`undefined`);
      gen.var(names_1.default.parentDataProperty, (0, codegen_1._)`undefined`);
      gen.var(names_1.default.rootData, names_1.default.data);
      if (opts.dynamicRef)
        gen.var(names_1.default.dynamicAnchors, (0, codegen_1._)`{}`);
    });
  }
  function topSchemaObjCode(it) {
    const { schema, opts, gen } = it;
    validateFunction(it, () => {
      if (opts.$comment && schema.$comment)
        commentKeyword(it);
      checkNoDefault(it);
      gen.let(names_1.default.vErrors, null);
      gen.let(names_1.default.errors, 0);
      if (opts.unevaluated)
        resetEvaluated(it);
      typeAndKeywords(it);
      returnResults(it);
    });
    return;
  }
  function resetEvaluated(it) {
    const { gen, validateName } = it;
    it.evaluated = gen.const("evaluated", (0, codegen_1._)`${validateName}.evaluated`);
    gen.if((0, codegen_1._)`${it.evaluated}.dynamicProps`, () => gen.assign((0, codegen_1._)`${it.evaluated}.props`, (0, codegen_1._)`undefined`));
    gen.if((0, codegen_1._)`${it.evaluated}.dynamicItems`, () => gen.assign((0, codegen_1._)`${it.evaluated}.items`, (0, codegen_1._)`undefined`));
  }
  function funcSourceUrl(schema, opts) {
    const schId = typeof schema == "object" && schema[opts.schemaId];
    return schId && (opts.code.source || opts.code.process) ? (0, codegen_1._)`/*# sourceURL=${schId} */` : codegen_1.nil;
  }
  function subschemaCode(it, valid) {
    if (isSchemaObj(it)) {
      checkKeywords(it);
      if (schemaCxtHasRules(it)) {
        subSchemaObjCode(it, valid);
        return;
      }
    }
    (0, boolSchema_1.boolOrEmptySchema)(it, valid);
  }
  function schemaCxtHasRules({ schema, self }) {
    if (typeof schema == "boolean")
      return !schema;
    for (const key in schema)
      if (self.RULES.all[key])
        return true;
    return false;
  }
  function isSchemaObj(it) {
    return typeof it.schema != "boolean";
  }
  function subSchemaObjCode(it, valid) {
    const { schema, gen, opts } = it;
    if (opts.$comment && schema.$comment)
      commentKeyword(it);
    updateContext(it);
    checkAsyncSchema(it);
    const errsCount = gen.const("_errs", names_1.default.errors);
    typeAndKeywords(it, errsCount);
    gen.var(valid, (0, codegen_1._)`${errsCount} === ${names_1.default.errors}`);
  }
  function checkKeywords(it) {
    (0, util_1.checkUnknownRules)(it);
    checkRefsAndKeywords(it);
  }
  function typeAndKeywords(it, errsCount) {
    if (it.opts.jtd)
      return schemaKeywords(it, [], false, errsCount);
    const types = (0, dataType_1.getSchemaTypes)(it.schema);
    const checkedTypes = (0, dataType_1.coerceAndCheckDataType)(it, types);
    schemaKeywords(it, types, !checkedTypes, errsCount);
  }
  function checkRefsAndKeywords(it) {
    const { schema, errSchemaPath, opts, self } = it;
    if (schema.$ref && opts.ignoreKeywordsWithRef && (0, util_1.schemaHasRulesButRef)(schema, self.RULES)) {
      self.logger.warn(`$ref: keywords ignored in schema at path "${errSchemaPath}"`);
    }
  }
  function checkNoDefault(it) {
    const { schema, opts } = it;
    if (schema.default !== undefined && opts.useDefaults && opts.strictSchema) {
      (0, util_1.checkStrictMode)(it, "default is ignored in the schema root");
    }
  }
  function updateContext(it) {
    const schId = it.schema[it.opts.schemaId];
    if (schId)
      it.baseId = (0, resolve_1.resolveUrl)(it.opts.uriResolver, it.baseId, schId);
  }
  function checkAsyncSchema(it) {
    if (it.schema.$async && !it.schemaEnv.$async)
      throw new Error("async schema in sync schema");
  }
  function commentKeyword({ gen, schemaEnv, schema, errSchemaPath, opts }) {
    const msg = schema.$comment;
    if (opts.$comment === true) {
      gen.code((0, codegen_1._)`${names_1.default.self}.logger.log(${msg})`);
    } else if (typeof opts.$comment == "function") {
      const schemaPath = (0, codegen_1.str)`${errSchemaPath}/$comment`;
      const rootName = gen.scopeValue("root", { ref: schemaEnv.root });
      gen.code((0, codegen_1._)`${names_1.default.self}.opts.$comment(${msg}, ${schemaPath}, ${rootName}.schema)`);
    }
  }
  function returnResults(it) {
    const { gen, schemaEnv, validateName, ValidationError, opts } = it;
    if (schemaEnv.$async) {
      gen.if((0, codegen_1._)`${names_1.default.errors} === 0`, () => gen.return(names_1.default.data), () => gen.throw((0, codegen_1._)`new ${ValidationError}(${names_1.default.vErrors})`));
    } else {
      gen.assign((0, codegen_1._)`${validateName}.errors`, names_1.default.vErrors);
      if (opts.unevaluated)
        assignEvaluated(it);
      gen.return((0, codegen_1._)`${names_1.default.errors} === 0`);
    }
  }
  function assignEvaluated({ gen, evaluated, props, items }) {
    if (props instanceof codegen_1.Name)
      gen.assign((0, codegen_1._)`${evaluated}.props`, props);
    if (items instanceof codegen_1.Name)
      gen.assign((0, codegen_1._)`${evaluated}.items`, items);
  }
  function schemaKeywords(it, types, typeErrors, errsCount) {
    const { gen, schema, data, allErrors, opts, self } = it;
    const { RULES } = self;
    if (schema.$ref && (opts.ignoreKeywordsWithRef || !(0, util_1.schemaHasRulesButRef)(schema, RULES))) {
      gen.block(() => keywordCode(it, "$ref", RULES.all.$ref.definition));
      return;
    }
    if (!opts.jtd)
      checkStrictTypes(it, types);
    gen.block(() => {
      for (const group of RULES.rules)
        groupKeywords(group);
      groupKeywords(RULES.post);
    });
    function groupKeywords(group) {
      if (!(0, applicability_1.shouldUseGroup)(schema, group))
        return;
      if (group.type) {
        gen.if((0, dataType_2.checkDataType)(group.type, data, opts.strictNumbers));
        iterateKeywords(it, group);
        if (types.length === 1 && types[0] === group.type && typeErrors) {
          gen.else();
          (0, dataType_2.reportTypeError)(it);
        }
        gen.endIf();
      } else {
        iterateKeywords(it, group);
      }
      if (!allErrors)
        gen.if((0, codegen_1._)`${names_1.default.errors} === ${errsCount || 0}`);
    }
  }
  function iterateKeywords(it, group) {
    const { gen, schema, opts: { useDefaults } } = it;
    if (useDefaults)
      (0, defaults_1.assignDefaults)(it, group.type);
    gen.block(() => {
      for (const rule of group.rules) {
        if ((0, applicability_1.shouldUseRule)(schema, rule)) {
          keywordCode(it, rule.keyword, rule.definition, group.type);
        }
      }
    });
  }
  function checkStrictTypes(it, types) {
    if (it.schemaEnv.meta || !it.opts.strictTypes)
      return;
    checkContextTypes(it, types);
    if (!it.opts.allowUnionTypes)
      checkMultipleTypes(it, types);
    checkKeywordTypes(it, it.dataTypes);
  }
  function checkContextTypes(it, types) {
    if (!types.length)
      return;
    if (!it.dataTypes.length) {
      it.dataTypes = types;
      return;
    }
    types.forEach((t) => {
      if (!includesType(it.dataTypes, t)) {
        strictTypesError(it, `type "${t}" not allowed by context "${it.dataTypes.join(",")}"`);
      }
    });
    narrowSchemaTypes(it, types);
  }
  function checkMultipleTypes(it, ts) {
    if (ts.length > 1 && !(ts.length === 2 && ts.includes("null"))) {
      strictTypesError(it, "use allowUnionTypes to allow union type keyword");
    }
  }
  function checkKeywordTypes(it, ts) {
    const rules = it.self.RULES.all;
    for (const keyword in rules) {
      const rule = rules[keyword];
      if (typeof rule == "object" && (0, applicability_1.shouldUseRule)(it.schema, rule)) {
        const { type } = rule.definition;
        if (type.length && !type.some((t) => hasApplicableType(ts, t))) {
          strictTypesError(it, `missing type "${type.join(",")}" for keyword "${keyword}"`);
        }
      }
    }
  }
  function hasApplicableType(schTs, kwdT) {
    return schTs.includes(kwdT) || kwdT === "number" && schTs.includes("integer");
  }
  function includesType(ts, t) {
    return ts.includes(t) || t === "integer" && ts.includes("number");
  }
  function narrowSchemaTypes(it, withTypes) {
    const ts = [];
    for (const t of it.dataTypes) {
      if (includesType(withTypes, t))
        ts.push(t);
      else if (withTypes.includes("integer") && t === "number")
        ts.push("integer");
    }
    it.dataTypes = ts;
  }
  function strictTypesError(it, msg) {
    const schemaPath = it.schemaEnv.baseId + it.errSchemaPath;
    msg += ` at "${schemaPath}" (strictTypes)`;
    (0, util_1.checkStrictMode)(it, msg, it.opts.strictTypes);
  }

  class KeywordCxt {
    constructor(it, def, keyword) {
      (0, keyword_1.validateKeywordUsage)(it, def, keyword);
      this.gen = it.gen;
      this.allErrors = it.allErrors;
      this.keyword = keyword;
      this.data = it.data;
      this.schema = it.schema[keyword];
      this.$data = def.$data && it.opts.$data && this.schema && this.schema.$data;
      this.schemaValue = (0, util_1.schemaRefOrVal)(it, this.schema, keyword, this.$data);
      this.schemaType = def.schemaType;
      this.parentSchema = it.schema;
      this.params = {};
      this.it = it;
      this.def = def;
      if (this.$data) {
        this.schemaCode = it.gen.const("vSchema", getData(this.$data, it));
      } else {
        this.schemaCode = this.schemaValue;
        if (!(0, keyword_1.validSchemaType)(this.schema, def.schemaType, def.allowUndefined)) {
          throw new Error(`${keyword} value must be ${JSON.stringify(def.schemaType)}`);
        }
      }
      if ("code" in def ? def.trackErrors : def.errors !== false) {
        this.errsCount = it.gen.const("_errs", names_1.default.errors);
      }
    }
    result(condition, successAction, failAction) {
      this.failResult((0, codegen_1.not)(condition), successAction, failAction);
    }
    failResult(condition, successAction, failAction) {
      this.gen.if(condition);
      if (failAction)
        failAction();
      else
        this.error();
      if (successAction) {
        this.gen.else();
        successAction();
        if (this.allErrors)
          this.gen.endIf();
      } else {
        if (this.allErrors)
          this.gen.endIf();
        else
          this.gen.else();
      }
    }
    pass(condition, failAction) {
      this.failResult((0, codegen_1.not)(condition), undefined, failAction);
    }
    fail(condition) {
      if (condition === undefined) {
        this.error();
        if (!this.allErrors)
          this.gen.if(false);
        return;
      }
      this.gen.if(condition);
      this.error();
      if (this.allErrors)
        this.gen.endIf();
      else
        this.gen.else();
    }
    fail$data(condition) {
      if (!this.$data)
        return this.fail(condition);
      const { schemaCode } = this;
      this.fail((0, codegen_1._)`${schemaCode} !== undefined && (${(0, codegen_1.or)(this.invalid$data(), condition)})`);
    }
    error(append, errorParams, errorPaths) {
      if (errorParams) {
        this.setParams(errorParams);
        this._error(append, errorPaths);
        this.setParams({});
        return;
      }
      this._error(append, errorPaths);
    }
    _error(append, errorPaths) {
      (append ? errors_1.reportExtraError : errors_1.reportError)(this, this.def.error, errorPaths);
    }
    $dataError() {
      (0, errors_1.reportError)(this, this.def.$dataError || errors_1.keyword$DataError);
    }
    reset() {
      if (this.errsCount === undefined)
        throw new Error('add "trackErrors" to keyword definition');
      (0, errors_1.resetErrorsCount)(this.gen, this.errsCount);
    }
    ok(cond) {
      if (!this.allErrors)
        this.gen.if(cond);
    }
    setParams(obj, assign) {
      if (assign)
        Object.assign(this.params, obj);
      else
        this.params = obj;
    }
    block$data(valid, codeBlock, $dataValid = codegen_1.nil) {
      this.gen.block(() => {
        this.check$data(valid, $dataValid);
        codeBlock();
      });
    }
    check$data(valid = codegen_1.nil, $dataValid = codegen_1.nil) {
      if (!this.$data)
        return;
      const { gen, schemaCode, schemaType, def } = this;
      gen.if((0, codegen_1.or)((0, codegen_1._)`${schemaCode} === undefined`, $dataValid));
      if (valid !== codegen_1.nil)
        gen.assign(valid, true);
      if (schemaType.length || def.validateSchema) {
        gen.elseIf(this.invalid$data());
        this.$dataError();
        if (valid !== codegen_1.nil)
          gen.assign(valid, false);
      }
      gen.else();
    }
    invalid$data() {
      const { gen, schemaCode, schemaType, def, it } = this;
      return (0, codegen_1.or)(wrong$DataType(), invalid$DataSchema());
      function wrong$DataType() {
        if (schemaType.length) {
          if (!(schemaCode instanceof codegen_1.Name))
            throw new Error("ajv implementation error");
          const st = Array.isArray(schemaType) ? schemaType : [schemaType];
          return (0, codegen_1._)`${(0, dataType_2.checkDataTypes)(st, schemaCode, it.opts.strictNumbers, dataType_2.DataType.Wrong)}`;
        }
        return codegen_1.nil;
      }
      function invalid$DataSchema() {
        if (def.validateSchema) {
          const validateSchemaRef = gen.scopeValue("validate$data", { ref: def.validateSchema });
          return (0, codegen_1._)`!${validateSchemaRef}(${schemaCode})`;
        }
        return codegen_1.nil;
      }
    }
    subschema(appl, valid) {
      const subschema = (0, subschema_1.getSubschema)(this.it, appl);
      (0, subschema_1.extendSubschemaData)(subschema, this.it, appl);
      (0, subschema_1.extendSubschemaMode)(subschema, appl);
      const nextContext = { ...this.it, ...subschema, items: undefined, props: undefined };
      subschemaCode(nextContext, valid);
      return nextContext;
    }
    mergeEvaluated(schemaCxt, toName) {
      const { it, gen } = this;
      if (!it.opts.unevaluated)
        return;
      if (it.props !== true && schemaCxt.props !== undefined) {
        it.props = util_1.mergeEvaluated.props(gen, schemaCxt.props, it.props, toName);
      }
      if (it.items !== true && schemaCxt.items !== undefined) {
        it.items = util_1.mergeEvaluated.items(gen, schemaCxt.items, it.items, toName);
      }
    }
    mergeValidEvaluated(schemaCxt, valid) {
      const { it, gen } = this;
      if (it.opts.unevaluated && (it.props !== true || it.items !== true)) {
        gen.if(valid, () => this.mergeEvaluated(schemaCxt, codegen_1.Name));
        return true;
      }
    }
  }
  exports.KeywordCxt = KeywordCxt;
  function keywordCode(it, keyword, def, ruleType) {
    const cxt = new KeywordCxt(it, def, keyword);
    if ("code" in def) {
      def.code(cxt, ruleType);
    } else if (cxt.$data && def.validate) {
      (0, keyword_1.funcKeywordCode)(cxt, def);
    } else if ("macro" in def) {
      (0, keyword_1.macroKeywordCode)(cxt, def);
    } else if (def.compile || def.validate) {
      (0, keyword_1.funcKeywordCode)(cxt, def);
    }
  }
  var JSON_POINTER = /^\/(?:[^~]|~0|~1)*$/;
  var RELATIVE_JSON_POINTER = /^([0-9]+)(#|\/(?:[^~]|~0|~1)*)?$/;
  function getData($data, { dataLevel, dataNames, dataPathArr }) {
    let jsonPointer;
    let data;
    if ($data === "")
      return names_1.default.rootData;
    if ($data[0] === "/") {
      if (!JSON_POINTER.test($data))
        throw new Error(`Invalid JSON-pointer: ${$data}`);
      jsonPointer = $data;
      data = names_1.default.rootData;
    } else {
      const matches = RELATIVE_JSON_POINTER.exec($data);
      if (!matches)
        throw new Error(`Invalid JSON-pointer: ${$data}`);
      const up = +matches[1];
      jsonPointer = matches[2];
      if (jsonPointer === "#") {
        if (up >= dataLevel)
          throw new Error(errorMsg("property/index", up));
        return dataPathArr[dataLevel - up];
      }
      if (up > dataLevel)
        throw new Error(errorMsg("data", up));
      data = dataNames[dataLevel - up];
      if (!jsonPointer)
        return data;
    }
    let expr = data;
    const segments = jsonPointer.split("/");
    for (const segment of segments) {
      if (segment) {
        data = (0, codegen_1._)`${data}${(0, codegen_1.getProperty)((0, util_1.unescapeJsonPointer)(segment))}`;
        expr = (0, codegen_1._)`${expr} && ${data}`;
      }
    }
    return expr;
    function errorMsg(pointerType, up) {
      return `Cannot access ${pointerType} ${up} levels up, current level is ${dataLevel}`;
    }
  }
  exports.getData = getData;
});

// node_modules/ajv/dist/runtime/validation_error.js
var require_validation_error = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });

  class ValidationError extends Error {
    constructor(errors) {
      super("validation failed");
      this.errors = errors;
      this.ajv = this.validation = true;
    }
  }
  exports.default = ValidationError;
});

// node_modules/ajv/dist/compile/ref_error.js
var require_ref_error = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var resolve_1 = require_resolve();

  class MissingRefError extends Error {
    constructor(resolver, baseId, ref, msg) {
      super(msg || `can't resolve reference ${ref} from id ${baseId}`);
      this.missingRef = (0, resolve_1.resolveUrl)(resolver, baseId, ref);
      this.missingSchema = (0, resolve_1.normalizeId)((0, resolve_1.getFullPath)(resolver, this.missingRef));
    }
  }
  exports.default = MissingRefError;
});

// node_modules/ajv/dist/compile/index.js
var require_compile = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.resolveSchema = exports.getCompilingSchema = exports.resolveRef = exports.compileSchema = exports.SchemaEnv = undefined;
  var codegen_1 = require_codegen();
  var validation_error_1 = require_validation_error();
  var names_1 = require_names();
  var resolve_1 = require_resolve();
  var util_1 = require_util();
  var validate_1 = require_validate();

  class SchemaEnv {
    constructor(env) {
      var _a;
      this.refs = {};
      this.dynamicAnchors = {};
      let schema;
      if (typeof env.schema == "object")
        schema = env.schema;
      this.schema = env.schema;
      this.schemaId = env.schemaId;
      this.root = env.root || this;
      this.baseId = (_a = env.baseId) !== null && _a !== undefined ? _a : (0, resolve_1.normalizeId)(schema === null || schema === undefined ? undefined : schema[env.schemaId || "$id"]);
      this.schemaPath = env.schemaPath;
      this.localRefs = env.localRefs;
      this.meta = env.meta;
      this.$async = schema === null || schema === undefined ? undefined : schema.$async;
      this.refs = {};
    }
  }
  exports.SchemaEnv = SchemaEnv;
  function compileSchema(sch) {
    const _sch = getCompilingSchema.call(this, sch);
    if (_sch)
      return _sch;
    const rootId = (0, resolve_1.getFullPath)(this.opts.uriResolver, sch.root.baseId);
    const { es5, lines } = this.opts.code;
    const { ownProperties } = this.opts;
    const gen = new codegen_1.CodeGen(this.scope, { es5, lines, ownProperties });
    let _ValidationError;
    if (sch.$async) {
      _ValidationError = gen.scopeValue("Error", {
        ref: validation_error_1.default,
        code: (0, codegen_1._)`require("ajv/dist/runtime/validation_error").default`
      });
    }
    const validateName = gen.scopeName("validate");
    sch.validateName = validateName;
    const schemaCxt = {
      gen,
      allErrors: this.opts.allErrors,
      data: names_1.default.data,
      parentData: names_1.default.parentData,
      parentDataProperty: names_1.default.parentDataProperty,
      dataNames: [names_1.default.data],
      dataPathArr: [codegen_1.nil],
      dataLevel: 0,
      dataTypes: [],
      definedProperties: new Set,
      topSchemaRef: gen.scopeValue("schema", this.opts.code.source === true ? { ref: sch.schema, code: (0, codegen_1.stringify)(sch.schema) } : { ref: sch.schema }),
      validateName,
      ValidationError: _ValidationError,
      schema: sch.schema,
      schemaEnv: sch,
      rootId,
      baseId: sch.baseId || rootId,
      schemaPath: codegen_1.nil,
      errSchemaPath: sch.schemaPath || (this.opts.jtd ? "" : "#"),
      errorPath: (0, codegen_1._)`""`,
      opts: this.opts,
      self: this
    };
    let sourceCode;
    try {
      this._compilations.add(sch);
      (0, validate_1.validateFunctionCode)(schemaCxt);
      gen.optimize(this.opts.code.optimize);
      const validateCode = gen.toString();
      sourceCode = `${gen.scopeRefs(names_1.default.scope)}return ${validateCode}`;
      if (this.opts.code.process)
        sourceCode = this.opts.code.process(sourceCode, sch);
      const makeValidate = new Function(`${names_1.default.self}`, `${names_1.default.scope}`, sourceCode);
      const validate = makeValidate(this, this.scope.get());
      this.scope.value(validateName, { ref: validate });
      validate.errors = null;
      validate.schema = sch.schema;
      validate.schemaEnv = sch;
      if (sch.$async)
        validate.$async = true;
      if (this.opts.code.source === true) {
        validate.source = { validateName, validateCode, scopeValues: gen._values };
      }
      if (this.opts.unevaluated) {
        const { props, items } = schemaCxt;
        validate.evaluated = {
          props: props instanceof codegen_1.Name ? undefined : props,
          items: items instanceof codegen_1.Name ? undefined : items,
          dynamicProps: props instanceof codegen_1.Name,
          dynamicItems: items instanceof codegen_1.Name
        };
        if (validate.source)
          validate.source.evaluated = (0, codegen_1.stringify)(validate.evaluated);
      }
      sch.validate = validate;
      return sch;
    } catch (e) {
      delete sch.validate;
      delete sch.validateName;
      if (sourceCode)
        this.logger.error("Error compiling schema, function code:", sourceCode);
      throw e;
    } finally {
      this._compilations.delete(sch);
    }
  }
  exports.compileSchema = compileSchema;
  function resolveRef(root, baseId, ref) {
    var _a;
    ref = (0, resolve_1.resolveUrl)(this.opts.uriResolver, baseId, ref);
    const schOrFunc = root.refs[ref];
    if (schOrFunc)
      return schOrFunc;
    let _sch = resolve.call(this, root, ref);
    if (_sch === undefined) {
      const schema = (_a = root.localRefs) === null || _a === undefined ? undefined : _a[ref];
      const { schemaId } = this.opts;
      if (schema)
        _sch = new SchemaEnv({ schema, schemaId, root, baseId });
    }
    if (_sch === undefined)
      return;
    return root.refs[ref] = inlineOrCompile.call(this, _sch);
  }
  exports.resolveRef = resolveRef;
  function inlineOrCompile(sch) {
    if ((0, resolve_1.inlineRef)(sch.schema, this.opts.inlineRefs))
      return sch.schema;
    return sch.validate ? sch : compileSchema.call(this, sch);
  }
  function getCompilingSchema(schEnv) {
    for (const sch of this._compilations) {
      if (sameSchemaEnv(sch, schEnv))
        return sch;
    }
  }
  exports.getCompilingSchema = getCompilingSchema;
  function sameSchemaEnv(s1, s2) {
    return s1.schema === s2.schema && s1.root === s2.root && s1.baseId === s2.baseId;
  }
  function resolve(root, ref) {
    let sch;
    while (typeof (sch = this.refs[ref]) == "string")
      ref = sch;
    return sch || this.schemas[ref] || resolveSchema.call(this, root, ref);
  }
  function resolveSchema(root, ref) {
    const p = this.opts.uriResolver.parse(ref);
    const refPath = (0, resolve_1._getFullPath)(this.opts.uriResolver, p);
    let baseId = (0, resolve_1.getFullPath)(this.opts.uriResolver, root.baseId, undefined);
    if (Object.keys(root.schema).length > 0 && refPath === baseId) {
      return getJsonPointer.call(this, p, root);
    }
    const id = (0, resolve_1.normalizeId)(refPath);
    const schOrRef = this.refs[id] || this.schemas[id];
    if (typeof schOrRef == "string") {
      const sch = resolveSchema.call(this, root, schOrRef);
      if (typeof (sch === null || sch === undefined ? undefined : sch.schema) !== "object")
        return;
      return getJsonPointer.call(this, p, sch);
    }
    if (typeof (schOrRef === null || schOrRef === undefined ? undefined : schOrRef.schema) !== "object")
      return;
    if (!schOrRef.validate)
      compileSchema.call(this, schOrRef);
    if (id === (0, resolve_1.normalizeId)(ref)) {
      const { schema } = schOrRef;
      const { schemaId } = this.opts;
      const schId = schema[schemaId];
      if (schId)
        baseId = (0, resolve_1.resolveUrl)(this.opts.uriResolver, baseId, schId);
      return new SchemaEnv({ schema, schemaId, root, baseId });
    }
    return getJsonPointer.call(this, p, schOrRef);
  }
  exports.resolveSchema = resolveSchema;
  var PREVENT_SCOPE_CHANGE = new Set([
    "properties",
    "patternProperties",
    "enum",
    "dependencies",
    "definitions"
  ]);
  function getJsonPointer(parsedRef, { baseId, schema, root }) {
    var _a;
    if (((_a = parsedRef.fragment) === null || _a === undefined ? undefined : _a[0]) !== "/")
      return;
    for (const part of parsedRef.fragment.slice(1).split("/")) {
      if (typeof schema === "boolean")
        return;
      const partSchema = schema[(0, util_1.unescapeFragment)(part)];
      if (partSchema === undefined)
        return;
      schema = partSchema;
      const schId = typeof schema === "object" && schema[this.opts.schemaId];
      if (!PREVENT_SCOPE_CHANGE.has(part) && schId) {
        baseId = (0, resolve_1.resolveUrl)(this.opts.uriResolver, baseId, schId);
      }
    }
    let env;
    if (typeof schema != "boolean" && schema.$ref && !(0, util_1.schemaHasRulesButRef)(schema, this.RULES)) {
      const $ref = (0, resolve_1.resolveUrl)(this.opts.uriResolver, baseId, schema.$ref);
      env = resolveSchema.call(this, root, $ref);
    }
    const { schemaId } = this.opts;
    env = env || new SchemaEnv({ schema, schemaId, root, baseId });
    if (env.schema !== env.root.schema)
      return env;
    return;
  }
});

// node_modules/ajv/dist/refs/data.json
var require_data = __commonJS(function(exports, module) {
  module.exports = {
    $id: "https://raw.githubusercontent.com/ajv-validator/ajv/master/lib/refs/data.json#",
    description: "Meta-schema for $data reference (JSON AnySchema extension proposal)",
    type: "object",
    required: ["$data"],
    properties: {
      $data: {
        type: "string",
        anyOf: [{ format: "relative-json-pointer" }, { format: "json-pointer" }]
      }
    },
    additionalProperties: false
  };
});

// node_modules/fast-uri/lib/utils.js
var require_utils = __commonJS(function(exports, module) {
  var isUUID = RegExp.prototype.test.bind(/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/iu);
  var isIPv4 = RegExp.prototype.test.bind(/^(?:(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]\d|\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]\d|\d)$/u);
  var isPort = RegExp.prototype.test.bind(/^\d*$/u);
  var isHexPair = RegExp.prototype.test.bind(/^[\da-f]{2}$/iu);
  var isUnreserved = RegExp.prototype.test.bind(/^[\da-z\-._~]$/iu);
  var isPathCharacter = RegExp.prototype.test.bind(/^[A-Za-z0-9\-._~!$&'()*+,;=:@/]$/u);
  var isQueryFragmentCharacter = RegExp.prototype.test.bind(/^[A-Za-z0-9\-._~!$&'()*+,;=:@/?]$/u);
  var isUserinfoCharacter = RegExp.prototype.test.bind(/^[A-Za-z0-9\-._~!$&'()*+,;=:]$/u);
  var BYTE_HEX = new Array(256);
  {
    const HEX_DIGITS = "0123456789ABCDEF";
    for (let i = 0;i < 256; i++) {
      BYTE_HEX[i] = "%" + HEX_DIGITS[i >> 4] + HEX_DIGITS[i & 15];
    }
  }
  function percentEncodeNonAscii(cp) {
    if (cp < 2048) {
      return BYTE_HEX[192 | cp >> 6] + BYTE_HEX[128 | cp & 63];
    }
    if (cp < 65536) {
      return BYTE_HEX[224 | cp >> 12] + BYTE_HEX[128 | cp >> 6 & 63] + BYTE_HEX[128 | cp & 63];
    }
    return BYTE_HEX[240 | cp >> 18] + BYTE_HEX[128 | cp >> 12 & 63] + BYTE_HEX[128 | cp >> 6 & 63] + BYTE_HEX[128 | cp & 63];
  }
  function stringArrayToHexStripped(input) {
    let acc = "";
    let code = 0;
    let i = 0;
    for (i = 0;i < input.length; i++) {
      code = input[i].charCodeAt(0);
      if (code === 48) {
        continue;
      }
      if (!(code >= 48 && code <= 57 || code >= 65 && code <= 70 || code >= 97 && code <= 102)) {
        return "";
      }
      acc += input[i];
      break;
    }
    for (i += 1;i < input.length; i++) {
      code = input[i].charCodeAt(0);
      if (!(code >= 48 && code <= 57 || code >= 65 && code <= 70 || code >= 97 && code <= 102)) {
        return "";
      }
      acc += input[i];
    }
    return acc;
  }
  var isHextet = RegExp.prototype.test.bind(/^[\dA-Fa-f]{1,4}$/);
  var isIPvFuture = RegExp.prototype.test.bind(/^[vV][\dA-Fa-f]+\.[A-Za-z\d\-._~!$&'()*+,;=:]+$/);
  var isZoneCharacter = RegExp.prototype.test.bind(/^[A-Za-z\d\-._~]$/);
  var nonSimpleDomain = RegExp.prototype.test.bind(/[^!"$&'()*+,\-.;=_`a-z{}~]/u);
  function isZoneIdentifier(zone) {
    if (zone.length === 0)
      return false;
    for (let i = 0;i < zone.length; i++) {
      if (isZoneCharacter(zone[i]))
        continue;
      if (zone[i] === "%" && i + 2 < zone.length && isHexPair(zone.slice(i + 1, i + 3))) {
        i += 2;
        continue;
      }
      return false;
    }
    return true;
  }
  function compressIPv6ZeroRun(hextets) {
    let bestStart = -1;
    let bestLength = 0;
    let runStart = -1;
    let runLength = 0;
    for (let i = 0;i < hextets.length; i++) {
      if (hextets[i] === "0") {
        if (runStart === -1)
          runStart = i;
        runLength++;
        if (runLength > bestLength) {
          bestLength = runLength;
          bestStart = runStart;
        }
      } else {
        runStart = -1;
        runLength = 0;
      }
    }
    if (bestLength < 2)
      return hextets.join(":");
    const head = hextets.slice(0, bestStart).join(":");
    const tail = hextets.slice(bestStart + bestLength).join(":");
    return head + "::" + tail;
  }
  function normalizeIPv6Address(input) {
    const compression = input.indexOf("::");
    if (compression !== -1 && input.indexOf("::", compression + 1) !== -1)
      return;
    const left = compression === -1 ? input.split(":") : input.slice(0, compression).split(":");
    const right = compression === -1 ? [] : input.slice(compression + 2).split(":");
    if (compression !== -1) {
      if (left.length === 1 && left[0] === "")
        left.length = 0;
      if (right.length === 1 && right[0] === "")
        right.length = 0;
    }
    const parts = left.concat(right);
    let hextetCount = 0;
    for (let i = 0;i < parts.length; i++) {
      const part = parts[i];
      if (part === "")
        return;
      if (part.indexOf(".") !== -1) {
        if (i !== parts.length - 1 || compression !== -1 && right.length === 0 || !isIPv4(part))
          return;
        hextetCount += 2;
        continue;
      }
      if (!isHextet(part))
        return;
      parts[i] = parseInt(part, 16).toString(16);
      hextetCount++;
    }
    if (compression === -1) {
      if (hextetCount !== 8)
        return;
      return compressIPv6ZeroRun(parts);
    }
    if (hextetCount >= 8)
      return;
    const expanded = parts.slice(0, left.length);
    for (let i = hextetCount;i < 8; i++)
      expanded.push("0");
    for (let i = left.length;i < parts.length; i++)
      expanded.push(parts[i]);
    return compressIPv6ZeroRun(expanded);
  }
  function normalizeIPv6(host) {
    const bracketed = host[0] === "[" && host[host.length - 1] === "]";
    const hasBracket = host[0] === "[" || host[host.length - 1] === "]";
    if (hasBracket && !bracketed)
      return { host, isIPV6: false, error: true };
    let input = bracketed ? host.slice(1, -1) : host;
    if (bracketed && isIPvFuture(input)) {
      input = input.toLowerCase();
      return { host: `[${input}]`, escapedHost: input, isIPV6: false, isIPVFuture: true };
    }
    if (findToken(input, ":") < 2) {
      return { host, isIPV6: false, error: bracketed };
    }
    let zoneIdentifier = "";
    const zoneSeparator = input.indexOf("%");
    if (zoneSeparator !== -1) {
      const separatorLength = input.slice(zoneSeparator, zoneSeparator + 3).toLowerCase() === "%25" ? 3 : 1;
      zoneIdentifier = input.slice(zoneSeparator + separatorLength);
      if (!isZoneIdentifier(zoneIdentifier))
        return { host, isIPV6: false, error: true };
      input = input.slice(0, zoneSeparator);
    }
    const address = normalizeIPv6Address(input);
    if (address === undefined)
      return { host, isIPV6: false, error: true };
    return {
      host: address + (zoneIdentifier ? "%" + zoneIdentifier : ""),
      escapedHost: address + (zoneIdentifier ? "%25" + zoneIdentifier : ""),
      isIPV6: true
    };
  }
  function findToken(str, token) {
    let ind = 0;
    for (let i = 0;i < str.length; i++) {
      if (str[i] === token)
        ind++;
    }
    return ind;
  }
  function removeDotSegments(path) {
    let input = path;
    const output = [];
    let nextSlash = -1;
    let len = 0;
    while (len = input.length) {
      if (len === 1) {
        if (input === ".") {
          break;
        } else if (input === "/") {
          output.push("/");
          break;
        } else {
          output.push(input);
          break;
        }
      } else if (len === 2) {
        if (input[0] === ".") {
          if (input[1] === ".") {
            break;
          } else if (input[1] === "/") {
            input = input.slice(2);
            continue;
          }
        } else if (input[0] === "/") {
          if (input[1] === "." || input[1] === "/") {
            output.push("/");
            break;
          }
        }
      } else if (len === 3) {
        if (input === "/..") {
          if (output.length !== 0) {
            output.pop();
          }
          output.push("/");
          break;
        }
      }
      if (input[0] === ".") {
        if (input[1] === ".") {
          if (input[2] === "/") {
            input = input.slice(3);
            continue;
          }
        } else if (input[1] === "/") {
          input = input.slice(2);
          continue;
        }
      } else if (input[0] === "/") {
        if (input[1] === ".") {
          if (input[2] === "/") {
            input = input.slice(2);
            continue;
          } else if (input[2] === ".") {
            if (input[3] === "/") {
              input = input.slice(3);
              if (output.length !== 0) {
                output.pop();
              }
              continue;
            }
          }
        }
      }
      if ((nextSlash = input.indexOf("/", 1)) === -1) {
        output.push(input);
        break;
      } else {
        output.push(input.slice(0, nextSlash));
        input = input.slice(nextSlash);
      }
    }
    return output.join("");
  }
  function removeDotSegmentsRelative(path) {
    if (path === "" || path[0] === "/") {
      return removeDotSegments(path);
    }
    const segments = path.split("/");
    const last = segments.length - 1;
    const output = [];
    let trailingDirectory = false;
    for (let i = 0;i <= last; i++) {
      const segment = segments[i];
      if (segment === "." || segment === "..") {
        if (segment === "..") {
          if (output.length !== 0 && output[output.length - 1] !== "..") {
            output.pop();
          } else {
            output.push("..");
          }
        }
        trailingDirectory = i === last;
      } else {
        output.push(segment);
      }
    }
    if (trailingDirectory && output[output.length - 1] !== "..") {
      output.push("");
    }
    if (output.length === 0 || output[0] === "" || output[0].includes(":")) {
      output.unshift(".");
    }
    return output.join("/");
  }
  var HOST_DELIMS = { "@": "%40", "/": "%2F", "?": "%3F", "#": "%23", ":": "%3A" };
  var HOST_DELIM_RE = /[@/?#:]/g;
  var HOST_DELIM_NO_COLON_RE = /[@/?#]/g;
  function reescapeHostDelimiters(host, isIP) {
    const re = isIP ? HOST_DELIM_NO_COLON_RE : HOST_DELIM_RE;
    re.lastIndex = 0;
    return host.replace(re, (ch) => HOST_DELIMS[ch]);
  }
  function normalizePercentEncoding(input, decodeUnreserved = false) {
    if (input.indexOf("%") === -1) {
      return input;
    }
    let output = "";
    for (let i = 0;i < input.length; i++) {
      if (input[i] === "%" && i + 2 < input.length) {
        const hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          const normalizedHex = hex.toUpperCase();
          const decoded = String.fromCharCode(parseInt(normalizedHex, 16));
          if (decodeUnreserved && isUnreserved(decoded)) {
            output += decoded;
          } else {
            output += "%" + normalizedHex;
          }
          i += 2;
          continue;
        }
      }
      output += input[i];
    }
    return output;
  }
  function normalizePathEncoding(input) {
    let output = "";
    for (let i = 0;i < input.length; i++) {
      const ch = input[i];
      if (ch === "%" && i + 2 < input.length) {
        const hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          const normalizedHex = hex.toUpperCase();
          const decoded = String.fromCharCode(parseInt(normalizedHex, 16));
          if (decoded !== "." && isUnreserved(decoded)) {
            output += decoded;
          } else {
            output += "%" + normalizedHex;
          }
          i += 2;
          continue;
        }
      }
      if (isPathCharacter(ch)) {
        output += ch;
      } else {
        const code = input.charCodeAt(i);
        if (code < 128) {
          output += isEscapeSafe(code) ? ch : BYTE_HEX[code];
        } else if (code < 55296 || code > 57343) {
          output += percentEncodeNonAscii(code);
        } else if (code <= 56319 && i + 1 < input.length) {
          const low = input.charCodeAt(i + 1);
          if (low >= 56320 && low <= 57343) {
            output += percentEncodeNonAscii(65536 + (code - 55296 << 10) + (low - 56320));
            i++;
          } else {
            output += percentEncodeNonAscii(65533);
          }
        } else {
          output += percentEncodeNonAscii(65533);
        }
      }
    }
    return output;
  }
  function serializePathEncoding(input, pathNoScheme = false) {
    let output = "";
    let firstSegment = pathNoScheme && input[0] !== "/";
    for (let i = 0;i < input.length; i++) {
      const ch = input[i];
      if (ch === "%" && i + 2 < input.length) {
        const hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          output += "%" + hex.toUpperCase();
          i += 2;
          continue;
        }
      }
      if (ch === "/") {
        firstSegment = false;
      }
      if (isPathCharacter(ch) && (ch !== ":" || !firstSegment)) {
        output += ch;
      } else {
        const code = input.charCodeAt(i);
        if (code < 128) {
          output += BYTE_HEX[code];
        } else if (code < 55296 || code > 57343) {
          output += percentEncodeNonAscii(code);
        } else if (code <= 56319 && i + 1 < input.length) {
          const low = input.charCodeAt(i + 1);
          if (low >= 56320 && low <= 57343) {
            output += percentEncodeNonAscii(65536 + (code - 55296 << 10) + (low - 56320));
            i++;
          } else {
            output += percentEncodeNonAscii(65533);
          }
        } else {
          output += percentEncodeNonAscii(65533);
        }
      }
    }
    return output;
  }
  function encodeComponent(input, isAllowed) {
    let output = "";
    for (let i = 0;i < input.length; i++) {
      const ch = input[i];
      if (ch === "%" && i + 2 < input.length) {
        const hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          output += "%" + hex.toUpperCase();
          i += 2;
          continue;
        }
      }
      if (isAllowed(ch)) {
        output += ch;
      } else {
        const code = input.charCodeAt(i);
        if (code < 128) {
          output += BYTE_HEX[code];
        } else if (code < 55296 || code > 57343) {
          output += percentEncodeNonAscii(code);
        } else if (code <= 56319 && i + 1 < input.length) {
          const low = input.charCodeAt(i + 1);
          if (low >= 56320 && low <= 57343) {
            output += percentEncodeNonAscii(65536 + (code - 55296 << 10) + (low - 56320));
            i++;
          } else {
            output += percentEncodeNonAscii(65533);
          }
        } else {
          output += percentEncodeNonAscii(65533);
        }
      }
    }
    return output;
  }
  function encodeUserinfo(input) {
    return encodeComponent(input, isUserinfoCharacter);
  }
  function encodeQuery(input) {
    return encodeComponent(input, isQueryFragmentCharacter);
  }
  function encodeFragment(input) {
    return encodeComponent(input, isQueryFragmentCharacter);
  }
  function isEscapeSafe(cp) {
    return cp >= 48 && cp <= 57 || cp >= 65 && cp <= 90 || cp >= 97 && cp <= 122 || cp === 42 || cp === 43 || cp === 45 || cp === 46 || cp === 47 || cp === 64 || cp === 95;
  }
  function normalizeQueryFragmentEncoding(input) {
    let output = "";
    for (let i = 0;i < input.length; i++) {
      const ch = input[i];
      if (ch === "%" && i + 2 < input.length) {
        const hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          const normalizedHex = hex.toUpperCase();
          const decoded = String.fromCharCode(parseInt(normalizedHex, 16));
          if (isUnreserved(decoded)) {
            output += decoded;
          } else {
            output += "%" + normalizedHex;
          }
          i += 2;
          continue;
        }
      }
      if (isQueryFragmentCharacter(ch)) {
        output += ch;
      } else {
        const code = input.charCodeAt(i);
        if (code < 128) {
          output += isEscapeSafe(code) ? ch : BYTE_HEX[code];
        } else if (code < 55296 || code > 57343) {
          output += percentEncodeNonAscii(code);
        } else if (code <= 56319 && i + 1 < input.length) {
          const low = input.charCodeAt(i + 1);
          if (low >= 56320 && low <= 57343) {
            output += percentEncodeNonAscii(65536 + (code - 55296 << 10) + (low - 56320));
            i++;
          } else {
            output += percentEncodeNonAscii(65533);
          }
        } else {
          output += percentEncodeNonAscii(65533);
        }
      }
    }
    return output;
  }
  function escapePreservingEscapes(input) {
    let output = "";
    for (let i = 0;i < input.length; i++) {
      if (input[i] === "%" && i + 2 < input.length) {
        const hex = input.slice(i + 1, i + 3);
        if (isHexPair(hex)) {
          output += "%" + hex.toUpperCase();
          i += 2;
          continue;
        }
      }
      output += escape(input[i]);
    }
    return output;
  }
  function recomposeAuthority(component) {
    const uriTokens = [];
    if (component.userinfo !== undefined) {
      uriTokens.push(encodeUserinfo(component.userinfo));
      uriTokens.push("@");
    }
    if (component.host !== undefined) {
      let host = component.host;
      if (!isIPv4(host)) {
        let ipV6res = normalizeIPv6(host);
        if (ipV6res.isIPV6 !== true && ipV6res.isIPVFuture !== true) {
          host = normalizePercentEncoding(host, true);
          ipV6res = normalizeIPv6(host);
        }
        if (ipV6res.isIPV6 === true || ipV6res.isIPVFuture === true) {
          host = `[${ipV6res.escapedHost}]`;
        } else {
          host = reescapeHostDelimiters(host, false);
        }
      }
      uriTokens.push(host);
    }
    if (typeof component.port === "number" || typeof component.port === "string") {
      const port = String(component.port);
      if (!isPort(port)) {
        throw new TypeError("URI port is malformed.");
      }
      uriTokens.push(":");
      uriTokens.push(port);
    }
    return uriTokens.length ? uriTokens.join("") : undefined;
  }
  module.exports = {
    nonSimpleDomain,
    recomposeAuthority,
    reescapeHostDelimiters,
    normalizePercentEncoding,
    normalizePathEncoding,
    serializePathEncoding,
    normalizeQueryFragmentEncoding,
    encodeUserinfo,
    encodeQuery,
    encodeFragment,
    escapePreservingEscapes,
    removeDotSegments,
    removeDotSegmentsRelative,
    isIPv4,
    isUUID,
    normalizeIPv6,
    stringArrayToHexStripped
  };
});

// node_modules/fast-uri/lib/schemes.js
var require_schemes = __commonJS(function(exports, module) {
  var { isUUID } = require_utils();
  var URN_REG = /^([\da-z][\d\-a-z]{0,31}):((?:[\w!$'()*+,\-./:;=@]|%[\da-f]{2})+)$/iu;
  var supportedSchemeNames = [
    "http",
    "https",
    "ws",
    "wss",
    "urn",
    "urn:uuid"
  ];
  function isValidSchemeName(name) {
    return supportedSchemeNames.indexOf(name) !== -1;
  }
  function wsIsSecure(wsComponent) {
    if (wsComponent.secure === true) {
      return true;
    } else if (wsComponent.secure === false) {
      return false;
    } else if (wsComponent.scheme) {
      return wsComponent.scheme.length === 3 && (wsComponent.scheme[0] === "w" || wsComponent.scheme[0] === "W") && (wsComponent.scheme[1] === "s" || wsComponent.scheme[1] === "S") && (wsComponent.scheme[2] === "s" || wsComponent.scheme[2] === "S");
    } else {
      return false;
    }
  }
  function httpParse(component) {
    if (!component.host) {
      component.error = component.error || "HTTP URIs must have a host.";
    }
    return component;
  }
  function httpSerialize(component) {
    const secure = String(component.scheme).toLowerCase() === "https";
    if (component.port === (secure ? 443 : 80) || component.port === "") {
      component.port = undefined;
    }
    if (!component.path) {
      component.path = "/";
    }
    return component;
  }
  function wsParse(wsComponent) {
    wsComponent.secure = wsIsSecure(wsComponent);
    wsComponent.resourceName = (wsComponent.path || "/") + (wsComponent.query ? "?" + wsComponent.query : "");
    wsComponent.path = undefined;
    wsComponent.query = undefined;
    return wsComponent;
  }
  function wsSerialize(wsComponent) {
    if (wsComponent.port === (wsIsSecure(wsComponent) ? 443 : 80) || wsComponent.port === "") {
      wsComponent.port = undefined;
    }
    if (typeof wsComponent.secure === "boolean") {
      wsComponent.scheme = wsComponent.secure ? "wss" : "ws";
      wsComponent.secure = undefined;
    }
    if (wsComponent.resourceName) {
      const queryIndex = wsComponent.resourceName.indexOf("?");
      const path = queryIndex === -1 ? wsComponent.resourceName : wsComponent.resourceName.slice(0, queryIndex);
      wsComponent.path = path && path !== "/" ? path : undefined;
      wsComponent.query = queryIndex === -1 ? undefined : wsComponent.resourceName.slice(queryIndex + 1);
      wsComponent.resourceName = undefined;
    }
    wsComponent.fragment = undefined;
    return wsComponent;
  }
  function urnParse(urnComponent, options) {
    if (!urnComponent.path) {
      urnComponent.error = "URN can not be parsed";
      return urnComponent;
    }
    const matches = urnComponent.path.match(URN_REG);
    if (matches && matches[0] === urnComponent.path) {
      const scheme = options.scheme || urnComponent.scheme || "urn";
      urnComponent.nid = matches[1].toLowerCase();
      urnComponent.nss = matches[2];
      const urnScheme = `${scheme}:${options.nid || urnComponent.nid}`;
      const schemeHandler = getSchemeHandler(urnScheme);
      urnComponent.path = undefined;
      if (schemeHandler) {
        urnComponent = schemeHandler.parse(urnComponent, options);
      }
    } else {
      urnComponent.error = urnComponent.error || "URN can not be parsed.";
    }
    return urnComponent;
  }
  function urnSerialize(urnComponent, options) {
    if (urnComponent.nid === undefined) {
      throw new Error("URN without nid cannot be serialized");
    }
    const scheme = options.scheme || urnComponent.scheme || "urn";
    const nid = urnComponent.nid.toLowerCase();
    const urnScheme = `${scheme}:${options.nid || nid}`;
    const schemeHandler = getSchemeHandler(urnScheme);
    if (schemeHandler) {
      urnComponent = schemeHandler.serialize(urnComponent, options);
    }
    const uriComponent = urnComponent;
    const nss = urnComponent.nss;
    uriComponent.path = `${nid || options.nid}:${nss}`;
    options.skipEscape = true;
    return uriComponent;
  }
  function urnuuidParse(urnComponent, options) {
    const uuidComponent = urnComponent;
    uuidComponent.uuid = uuidComponent.nss;
    uuidComponent.nss = undefined;
    if (!options.tolerant && (!uuidComponent.uuid || !isUUID(uuidComponent.uuid))) {
      uuidComponent.error = uuidComponent.error || "UUID is not valid.";
    }
    return uuidComponent;
  }
  function urnuuidSerialize(uuidComponent) {
    const urnComponent = uuidComponent;
    urnComponent.nss = (uuidComponent.uuid || "").toLowerCase();
    return urnComponent;
  }
  var http = {
    scheme: "http",
    domainHost: true,
    parse: httpParse,
    serialize: httpSerialize
  };
  var https = {
    scheme: "https",
    domainHost: http.domainHost,
    parse: httpParse,
    serialize: httpSerialize
  };
  var ws = {
    scheme: "ws",
    domainHost: true,
    parse: wsParse,
    serialize: wsSerialize
  };
  var wss = {
    scheme: "wss",
    domainHost: ws.domainHost,
    parse: ws.parse,
    serialize: ws.serialize
  };
  var urn = {
    scheme: "urn",
    parse: urnParse,
    serialize: urnSerialize,
    skipNormalize: true
  };
  var urnuuid = {
    scheme: "urn:uuid",
    parse: urnuuidParse,
    serialize: urnuuidSerialize,
    skipNormalize: true
  };
  var SCHEMES = {
    http,
    https,
    ws,
    wss,
    urn,
    "urn:uuid": urnuuid
  };
  Object.setPrototypeOf(SCHEMES, null);
  function getSchemeHandler(scheme) {
    return scheme && (SCHEMES[scheme] || SCHEMES[scheme.toLowerCase()]) || undefined;
  }
  module.exports = {
    wsIsSecure,
    SCHEMES,
    isValidSchemeName,
    getSchemeHandler
  };
});

// node_modules/fast-uri/index.js
var require_fast_uri = __commonJS(function(exports, module) {
  var { normalizeIPv6, removeDotSegments, removeDotSegmentsRelative, recomposeAuthority, normalizePercentEncoding, normalizePathEncoding, serializePathEncoding, normalizeQueryFragmentEncoding, encodeQuery, encodeFragment, reescapeHostDelimiters, isIPv4, nonSimpleDomain } = require_utils();
  var { SCHEMES, getSchemeHandler } = require_schemes();
  var VALID_SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*$/u;
  var MALFORMED_SCHEME_ERROR = "URI scheme is malformed.";
  var MALFORMED_HOST_ERROR = "URI host is malformed.";
  var FORBIDDEN_DOMAIN_HOST_CHARACTER = /[\0-\x20"#/:<>?@[\\\]^`{|}\x7F]/u;
  function validateScheme(scheme) {
    const stringScheme = String(scheme);
    if (!VALID_SCHEME.test(stringScheme)) {
      throw new TypeError(MALFORMED_SCHEME_ERROR);
    }
    return stringScheme;
  }
  function normalize(uri, options) {
    if (typeof uri === "string") {
      uri = normalizeString(uri, options);
    } else if (typeof uri === "object") {
      uri = parse(serialize(uri, options), options);
    }
    return uri;
  }
  function resolve(baseURI, relativeURI, options) {
    const schemelessOptions = options ? Object.assign({ scheme: "null" }, options) : { scheme: "null" };
    const {
      parsed: baseParsed,
      malformedAuthorityOrPort: baseMalformed,
      malformedPercentEncoding: baseMalformedPercentEncoding,
      malformedSchemeSpecific: baseMalformedSchemeSpecific,
      malformedHost: baseMalformedHost,
      malformedScheme: baseMalformedScheme
    } = parseWithStatus(baseURI, schemelessOptions);
    const {
      parsed: relativeParsed,
      malformedAuthorityOrPort: relativeMalformed,
      malformedPercentEncoding: relativeMalformedPercentEncoding,
      malformedSchemeSpecific: relativeMalformedSchemeSpecific,
      malformedHost: relativeMalformedHost,
      malformedScheme: relativeMalformedScheme
    } = parseWithStatus(relativeURI, schemelessOptions);
    if (baseMalformed || relativeMalformed || baseMalformedPercentEncoding || relativeMalformedPercentEncoding || baseMalformedSchemeSpecific || relativeMalformedSchemeSpecific || baseMalformedHost || relativeMalformedHost || baseMalformedScheme || relativeMalformedScheme) {
      throw new Error(baseParsed.error || relativeParsed.error || "URI is malformed.");
    }
    const resolved = resolveComponent(baseParsed, relativeParsed, schemelessOptions, true);
    const resolvedSchemeHandler = getSchemeHandler(options && options.scheme || resolved.scheme);
    const resolvedHost = resolved.host;
    const resolvedHostIsIP = resolvedHost !== undefined && resolvedHost !== "" && (isIPv4(resolvedHost) || normalizeIPv6(resolvedHost).isIPV6);
    if (hasForbiddenDomainHost(resolved, options || {}, resolvedSchemeHandler, resolvedHostIsIP)) {
      throw new Error(MALFORMED_HOST_ERROR);
    }
    canonicalizeHost(resolved, options || {}, resolvedSchemeHandler, resolvedHostIsIP);
    const encodedASCIIHost = resolvedHost && resolvedHost.indexOf("%") !== -1 && !/\P{ASCII}/u.test(resolvedHost);
    if (resolved.error && !encodedASCIIHost) {
      throw new Error(resolved.error);
    }
    schemelessOptions.skipEscape = true;
    return serialize(resolved, schemelessOptions);
  }
  function resolveComponent(base, relative, options, skipNormalization) {
    const target = {};
    if (!skipNormalization) {
      base = parse(serialize(base, options), options);
      relative = parse(serialize(relative, options), options);
    }
    options = options || {};
    if (!options.tolerant && relative.scheme) {
      target.scheme = relative.scheme;
      target.userinfo = relative.userinfo;
      target.host = relative.host;
      target.port = relative.port;
      target.path = removeDotSegments(relative.path || "");
      target.query = relative.query;
    } else {
      if (relative.userinfo !== undefined || relative.host !== undefined || relative.port !== undefined) {
        target.userinfo = relative.userinfo;
        target.host = relative.host;
        target.port = relative.port;
        target.path = removeDotSegments(relative.path || "");
        target.query = relative.query;
      } else {
        if (!relative.path) {
          target.path = base.path;
          if (relative.query !== undefined) {
            target.query = relative.query;
          } else {
            target.query = base.query;
          }
        } else {
          if (relative.path[0] === "/") {
            target.path = removeDotSegments(relative.path);
          } else {
            const baseHasAuthority = base.userinfo !== undefined || base.host !== undefined || base.port !== undefined;
            if (baseHasAuthority && !base.path) {
              target.path = "/" + relative.path;
            } else if (!base.path) {
              target.path = relative.path;
            } else {
              target.path = base.path.slice(0, base.path.lastIndexOf("/") + 1) + relative.path;
            }
            target.path = base.scheme === undefined && !baseHasAuthority && target.path[0] !== "/" ? removeDotSegmentsRelative(target.path) : removeDotSegments(target.path);
          }
          target.query = relative.query;
        }
        target.userinfo = base.userinfo;
        target.host = base.host;
        target.port = base.port;
      }
      target.scheme = base.scheme;
    }
    target.fragment = relative.fragment;
    return target;
  }
  function equal(uriA, uriB, options) {
    const normalizedA = normalizeComparableURI(uriA, options);
    const normalizedB = normalizeComparableURI(uriB, options);
    return normalizedA !== undefined && normalizedB !== undefined && normalizedA === normalizedB;
  }
  function serialize(cmpts, opts) {
    const component = {
      host: cmpts.host,
      scheme: cmpts.scheme,
      userinfo: cmpts.userinfo,
      port: cmpts.port,
      path: cmpts.path,
      query: cmpts.query,
      nid: cmpts.nid,
      nss: cmpts.nss,
      uuid: cmpts.uuid,
      fragment: cmpts.fragment,
      reference: cmpts.reference,
      resourceName: cmpts.resourceName,
      secure: cmpts.secure,
      error: ""
    };
    const options = Object.assign({}, opts);
    const uriTokens = [];
    if (component.scheme) {
      component.scheme = validateScheme(component.scheme);
    }
    const schemeHandler = getSchemeHandler(options.scheme || component.scheme);
    if (schemeHandler && schemeHandler.serialize)
      schemeHandler.serialize(component, options);
    const hasAuthority = component.userinfo !== undefined || component.host !== undefined || component.port !== undefined;
    const schemelessReference = (component.scheme === undefined || options.reference === "suffix") && !hasAuthority;
    const pathNoScheme = !options.skipEscape && schemelessReference;
    if (component.path !== undefined) {
      if (!options.skipEscape) {
        component.path = serializePathEncoding(component.path, pathNoScheme);
      } else {
        component.path = normalizePercentEncoding(component.path);
      }
    }
    if (options.reference !== "suffix" && component.scheme) {
      component.scheme = validateScheme(component.scheme);
      uriTokens.push(component.scheme, ":");
    }
    const authority = recomposeAuthority(component);
    if (authority !== undefined) {
      if (options.reference !== "suffix") {
        uriTokens.push("//");
      }
      uriTokens.push(authority);
      if (component.path && component.path[0] !== "/") {
        uriTokens.push("/");
      }
    }
    if (component.path !== undefined) {
      let s = component.path;
      if (!options.absolutePath && (!schemeHandler || !schemeHandler.absolutePath)) {
        s = schemelessReference && s[0] !== "/" ? removeDotSegmentsRelative(s) : removeDotSegments(s);
      }
      if (schemelessReference) {
        s = serializePathEncoding(s, true);
      }
      if (authority === undefined && s[0] === "/" && s[1] === "/") {
        s = "/%2F" + s.slice(2);
      }
      uriTokens.push(s);
    }
    if (component.query !== undefined) {
      uriTokens.push("?", encodeQuery(component.query));
    }
    if (component.fragment !== undefined) {
      uriTokens.push("#", encodeFragment(component.fragment));
    }
    return uriTokens.join("");
  }
  var URI_PARSE = /^(?:([^#/:?]+):)?(?:\/\/((?:([^#/?@]*)@)?(\[[^#/?\]]+\]|[^#/:?]*)(?::(\d*))?))?([^#?]*)(?:\?([^#]*))?(?:#((?:.|[\n\r])*))?/u;
  var AUTHORITY_PREFIX = /^(?:[^#/:?]+:)?\/\/([^/?#]*)/;
  var AUTHORITY_INTRODUCER_REGION = /^(?:[^#/:?]+:)?([/\\\t\n\r]*)/;
  function getParseError(parsed, matches) {
    if (matches[2] !== undefined && parsed.path && parsed.path[0] !== "/") {
      return 'URI path must start with "/" when authority is present.';
    }
    if (typeof parsed.port === "number" && (parsed.port < 0 || parsed.port > 65535)) {
      return "URI port is malformed.";
    }
    return;
  }
  function hasMalformedPercentEncoding(component) {
    if (component === undefined)
      return false;
    let percent = component.indexOf("%");
    while (percent !== -1) {
      if (percent + 2 >= component.length || !/^[\da-f]{2}$/iu.test(component.slice(percent + 1, percent + 3))) {
        return true;
      }
      percent = component.indexOf("%", percent + 3);
    }
    return false;
  }
  function isIPLiteral(host) {
    return host[0] === "[" && host[host.length - 1] === "]";
  }
  function hasMalformedComponentPercentEncoding(matches) {
    const host = matches[4];
    return hasMalformedPercentEncoding(matches[3]) || host !== undefined && !isIPLiteral(host) && hasMalformedPercentEncoding(host) || hasMalformedPercentEncoding(matches[6]) || hasMalformedPercentEncoding(matches[7]) || hasMalformedPercentEncoding(matches[8]);
  }
  function canonicalizeHost(parsed, options, schemeHandler, isIP) {
    if (hasForbiddenDomainHost(parsed, options, schemeHandler, isIP)) {
      parsed.error = parsed.error || MALFORMED_HOST_ERROR;
      return true;
    }
    if (!options.unicodeSupport && (!schemeHandler || !schemeHandler.unicodeSupport) && parsed.host && !isIPLiteral(parsed.host) && (options.domainHost || schemeHandler && schemeHandler.domainHost) && isIP === false && nonSimpleDomain(parsed.host)) {
      let url;
      try {
        url = new URL("http://" + parsed.host);
      } catch (e) {
        parsed.error = parsed.error || "Host's domain name can not be converted to ASCII: " + e;
        return true;
      }
      if (!isHostOnlyURL(url)) {
        parsed.error = parsed.error || MALFORMED_HOST_ERROR;
        return true;
      }
      parsed.host = url.hostname;
    }
    return false;
  }
  function hasForbiddenDomainHost(parsed, options, schemeHandler, isIP) {
    return Boolean(parsed.host && isIP === false && !isIPLiteral(parsed.host) && (options.domainHost || schemeHandler && schemeHandler.domainHost) && FORBIDDEN_DOMAIN_HOST_CHARACTER.test(parsed.host));
  }
  function isHostOnlyURL(url) {
    return url.username === "" && url.password === "" && url.port === "" && url.pathname === "/" && url.search === "" && url.hash === "" && url.hostname !== "";
  }
  function parseWithStatus(uri, opts) {
    const options = Object.assign({}, opts);
    const parsed = {
      scheme: undefined,
      userinfo: undefined,
      host: "",
      port: undefined,
      path: "",
      query: undefined,
      fragment: undefined
    };
    let malformedAuthorityOrPort = false;
    let malformedPercentEncoding = false;
    let malformedSchemeSpecific = false;
    let malformedHost = false;
    let malformedIPLiteral = false;
    let malformedScheme = false;
    let isIP = false;
    if (options.reference === "suffix") {
      if (options.scheme) {
        uri = options.scheme + ":" + uri;
      } else {
        uri = "//" + uri;
      }
    }
    const authorityMatch = uri.match(AUTHORITY_PREFIX);
    if (authorityMatch !== null && authorityMatch[1].indexOf("\\") !== -1) {
      parsed.error = "URI authority must not contain a literal backslash.";
      malformedAuthorityOrPort = true;
    }
    const introducerMatch = uri.match(AUTHORITY_INTRODUCER_REGION);
    if (introducerMatch !== null) {
      const region = introducerMatch[1];
      const normalizedRegion = region.replace(/[\t\n\r]/g, "");
      if (normalizedRegion.length >= 2) {
        if (normalizedRegion.slice(0, 2) !== "//") {
          parsed.error = parsed.error || "URI authority must not contain a literal backslash.";
          malformedAuthorityOrPort = true;
        } else if (region.length !== normalizedRegion.length) {
          parsed.error = parsed.error || "URI authority introducer must not contain whitespace.";
          malformedAuthorityOrPort = true;
        }
      }
    }
    const matches = uri.match(URI_PARSE);
    if (matches) {
      parsed.scheme = matches[1];
      parsed.userinfo = matches[3];
      parsed.host = matches[4];
      parsed.port = parseInt(matches[5], 10);
      parsed.path = matches[6] || "";
      parsed.query = matches[7];
      parsed.fragment = matches[8];
      if (parsed.scheme !== undefined) {
        if (VALID_SCHEME.test(parsed.scheme)) {
          parsed.scheme = parsed.scheme.toLowerCase();
        } else {
          parsed.error = parsed.error || MALFORMED_SCHEME_ERROR;
          malformedScheme = true;
        }
      }
      malformedPercentEncoding = hasMalformedComponentPercentEncoding(matches);
      if (malformedPercentEncoding) {
        parsed.error = parsed.error || "URI contains malformed percent-encoding.";
      }
      if (isNaN(parsed.port)) {
        parsed.port = matches[5];
      }
      const parseError = getParseError(parsed, matches);
      if (parseError !== undefined) {
        parsed.error = parsed.error || parseError;
        malformedAuthorityOrPort = true;
      }
      if (parsed.host) {
        const ipv4result = isIPv4(parsed.host);
        if (ipv4result === false) {
          const bracketedIPLiteral = isIPLiteral(parsed.host);
          const hasIPLiteralBracket = parsed.host.indexOf("[") !== -1 || parsed.host.indexOf("]") !== -1;
          const ipv6result = normalizeIPv6(parsed.host);
          isIP = ipv6result.isIPV6 || ipv6result.isIPVFuture === true;
          malformedIPLiteral = hasIPLiteralBracket && (!bracketedIPLiteral || ipv6result.error === true);
          parsed.host = isIP ? ipv6result.host : ipv6result.host.toLowerCase();
          if (malformedIPLiteral) {
            parsed.error = parsed.error || MALFORMED_HOST_ERROR;
            malformedAuthorityOrPort = true;
          }
        } else {
          isIP = true;
        }
      }
      if (parsed.scheme === undefined && parsed.userinfo === undefined && parsed.host === undefined && parsed.port === undefined && parsed.query === undefined && !parsed.path) {
        parsed.reference = "same-document";
      } else if (parsed.scheme === undefined) {
        parsed.reference = "relative";
      } else if (parsed.fragment === undefined) {
        parsed.reference = "absolute";
      } else {
        parsed.reference = "uri";
      }
      if (options.reference && options.reference !== "suffix" && options.reference !== parsed.reference) {
        parsed.error = parsed.error || "URI is not a " + options.reference + " reference.";
      }
      const schemeHandler = getSchemeHandler(options.scheme || parsed.scheme);
      if (!malformedIPLiteral) {
        malformedHost = canonicalizeHost(parsed, options, schemeHandler, isIP);
      }
      if (uri.indexOf("%") !== -1 && parsed.host !== undefined && !malformedIPLiteral) {
        let host = isIP ? parsed.host : normalizePercentEncoding(parsed.host, true);
        if (!isIP) {
          host = normalizePercentEncoding(host.toLowerCase());
        }
        parsed.host = isIP || options.scheme !== "null" ? reescapeHostDelimiters(host, isIP) : host;
      }
      if (!schemeHandler || schemeHandler && !schemeHandler.skipNormalize) {
        if (parsed.path) {
          parsed.path = normalizePathEncoding(parsed.path);
        }
        if (parsed.query) {
          parsed.query = normalizeQueryFragmentEncoding(parsed.query);
        }
        if (parsed.fragment) {
          parsed.fragment = normalizeQueryFragmentEncoding(parsed.fragment);
        }
      }
      if (schemeHandler && schemeHandler.parse) {
        schemeHandler.parse(parsed, options);
        if (schemeHandler === SCHEMES.urn && parsed.nid === undefined) {
          malformedSchemeSpecific = true;
        }
      }
    } else {
      parsed.error = parsed.error || "URI can not be parsed.";
    }
    return { parsed, malformedAuthorityOrPort, malformedPercentEncoding, malformedSchemeSpecific, malformedHost, malformedScheme };
  }
  function parse(uri, opts) {
    return parseWithStatus(uri, opts).parsed;
  }
  function normalizeString(uri, opts) {
    return normalizeStringWithStatus(uri, opts).normalized;
  }
  function normalizeStringWithStatus(uri, opts) {
    const { parsed, malformedAuthorityOrPort, malformedPercentEncoding, malformedSchemeSpecific, malformedHost, malformedScheme } = parseWithStatus(uri, opts);
    return {
      normalized: malformedAuthorityOrPort || malformedPercentEncoding || malformedSchemeSpecific || malformedHost || malformedScheme ? uri : serialize(parsed, opts),
      malformedAuthorityOrPort,
      malformedPercentEncoding,
      malformedSchemeSpecific,
      malformedHost,
      malformedScheme
    };
  }
  function normalizeComparableURI(uri, opts) {
    if (typeof uri !== "string" && typeof uri !== "object") {
      return;
    }
    let value;
    try {
      value = typeof uri === "string" ? uri : serialize(uri, opts);
    } catch {
      return;
    }
    const { normalized, malformedAuthorityOrPort, malformedPercentEncoding, malformedSchemeSpecific, malformedHost, malformedScheme } = normalizeStringWithStatus(value, opts);
    return malformedAuthorityOrPort || malformedPercentEncoding || malformedSchemeSpecific || malformedHost || malformedScheme ? undefined : normalized;
  }
  var fastUri = {
    SCHEMES,
    normalize,
    resolve,
    resolveComponent,
    equal,
    serialize,
    parse
  };
  module.exports = fastUri;
  module.exports.default = fastUri;
  module.exports.fastUri = fastUri;
});

// node_modules/ajv/dist/runtime/uri.js
var require_uri = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var uri = require_fast_uri();
  uri.code = 'require("ajv/dist/runtime/uri").default';
  exports.default = uri;
});

// node_modules/ajv/dist/core.js
var require_core = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.CodeGen = exports.Name = exports.nil = exports.stringify = exports.str = exports._ = exports.KeywordCxt = undefined;
  var validate_1 = require_validate();
  Object.defineProperty(exports, "KeywordCxt", { enumerable: true, get: function() {
    return validate_1.KeywordCxt;
  } });
  var codegen_1 = require_codegen();
  Object.defineProperty(exports, "_", { enumerable: true, get: function() {
    return codegen_1._;
  } });
  Object.defineProperty(exports, "str", { enumerable: true, get: function() {
    return codegen_1.str;
  } });
  Object.defineProperty(exports, "stringify", { enumerable: true, get: function() {
    return codegen_1.stringify;
  } });
  Object.defineProperty(exports, "nil", { enumerable: true, get: function() {
    return codegen_1.nil;
  } });
  Object.defineProperty(exports, "Name", { enumerable: true, get: function() {
    return codegen_1.Name;
  } });
  Object.defineProperty(exports, "CodeGen", { enumerable: true, get: function() {
    return codegen_1.CodeGen;
  } });
  var validation_error_1 = require_validation_error();
  var ref_error_1 = require_ref_error();
  var rules_1 = require_rules();
  var compile_1 = require_compile();
  var codegen_2 = require_codegen();
  var resolve_1 = require_resolve();
  var dataType_1 = require_dataType();
  var util_1 = require_util();
  var $dataRefSchema = require_data();
  var uri_1 = require_uri();
  var defaultRegExp = (str, flags) => new RegExp(str, flags);
  defaultRegExp.code = "new RegExp";
  var META_IGNORE_OPTIONS = ["removeAdditional", "useDefaults", "coerceTypes"];
  var EXT_SCOPE_NAMES = new Set([
    "validate",
    "serialize",
    "parse",
    "wrapper",
    "root",
    "schema",
    "keyword",
    "pattern",
    "formats",
    "validate$data",
    "func",
    "obj",
    "Error"
  ]);
  var removedOptions = {
    errorDataPath: "",
    format: "`validateFormats: false` can be used instead.",
    nullable: '"nullable" keyword is supported by default.',
    jsonPointers: "Deprecated jsPropertySyntax can be used instead.",
    extendRefs: "Deprecated ignoreKeywordsWithRef can be used instead.",
    missingRefs: "Pass empty schema with $id that should be ignored to ajv.addSchema.",
    processCode: "Use option `code: {process: (code, schemaEnv: object) => string}`",
    sourceCode: "Use option `code: {source: true}`",
    strictDefaults: "It is default now, see option `strict`.",
    strictKeywords: "It is default now, see option `strict`.",
    uniqueItems: '"uniqueItems" keyword is always validated.',
    unknownFormats: "Disable strict mode or pass `true` to `ajv.addFormat` (or `formats` option).",
    cache: "Map is used as cache, schema object as key.",
    serialize: "Map is used as cache, schema object as key.",
    ajvErrors: "It is default now."
  };
  var deprecatedOptions = {
    ignoreKeywordsWithRef: "",
    jsPropertySyntax: "",
    unicode: '"minLength"/"maxLength" account for unicode characters by default.'
  };
  var MAX_EXPRESSION = 200;
  function requiredOptions(o) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0;
    const s = o.strict;
    const _optz = (_a = o.code) === null || _a === undefined ? undefined : _a.optimize;
    const optimize = _optz === true || _optz === undefined ? 1 : _optz || 0;
    const regExp = (_c = (_b = o.code) === null || _b === undefined ? undefined : _b.regExp) !== null && _c !== undefined ? _c : defaultRegExp;
    const uriResolver = (_d = o.uriResolver) !== null && _d !== undefined ? _d : uri_1.default;
    return {
      strictSchema: (_f = (_e = o.strictSchema) !== null && _e !== undefined ? _e : s) !== null && _f !== undefined ? _f : true,
      strictNumbers: (_h = (_g = o.strictNumbers) !== null && _g !== undefined ? _g : s) !== null && _h !== undefined ? _h : true,
      strictTypes: (_k = (_j = o.strictTypes) !== null && _j !== undefined ? _j : s) !== null && _k !== undefined ? _k : "log",
      strictTuples: (_m = (_l = o.strictTuples) !== null && _l !== undefined ? _l : s) !== null && _m !== undefined ? _m : "log",
      strictRequired: (_p = (_o = o.strictRequired) !== null && _o !== undefined ? _o : s) !== null && _p !== undefined ? _p : false,
      code: o.code ? { ...o.code, optimize, regExp } : { optimize, regExp },
      loopRequired: (_q = o.loopRequired) !== null && _q !== undefined ? _q : MAX_EXPRESSION,
      loopEnum: (_r = o.loopEnum) !== null && _r !== undefined ? _r : MAX_EXPRESSION,
      meta: (_s = o.meta) !== null && _s !== undefined ? _s : true,
      messages: (_t = o.messages) !== null && _t !== undefined ? _t : true,
      inlineRefs: (_u = o.inlineRefs) !== null && _u !== undefined ? _u : true,
      schemaId: (_v = o.schemaId) !== null && _v !== undefined ? _v : "$id",
      addUsedSchema: (_w = o.addUsedSchema) !== null && _w !== undefined ? _w : true,
      validateSchema: (_x = o.validateSchema) !== null && _x !== undefined ? _x : true,
      validateFormats: (_y = o.validateFormats) !== null && _y !== undefined ? _y : true,
      unicodeRegExp: (_z = o.unicodeRegExp) !== null && _z !== undefined ? _z : true,
      int32range: (_0 = o.int32range) !== null && _0 !== undefined ? _0 : true,
      uriResolver
    };
  }

  class Ajv {
    constructor(opts = {}) {
      this.schemas = {};
      this.refs = {};
      this.formats = Object.create(null);
      this._compilations = new Set;
      this._loading = {};
      this._cache = new Map;
      opts = this.opts = { ...opts, ...requiredOptions(opts) };
      const { es5, lines } = this.opts.code;
      this.scope = new codegen_2.ValueScope({ scope: {}, prefixes: EXT_SCOPE_NAMES, es5, lines });
      this.logger = getLogger(opts.logger);
      const formatOpt = opts.validateFormats;
      opts.validateFormats = false;
      this.RULES = (0, rules_1.getRules)();
      checkOptions.call(this, removedOptions, opts, "NOT SUPPORTED");
      checkOptions.call(this, deprecatedOptions, opts, "DEPRECATED", "warn");
      this._metaOpts = getMetaSchemaOptions.call(this);
      if (opts.formats)
        addInitialFormats.call(this);
      this._addVocabularies();
      this._addDefaultMetaSchema();
      if (opts.keywords)
        addInitialKeywords.call(this, opts.keywords);
      if (typeof opts.meta == "object")
        this.addMetaSchema(opts.meta);
      addInitialSchemas.call(this);
      opts.validateFormats = formatOpt;
    }
    _addVocabularies() {
      this.addKeyword("$async");
    }
    _addDefaultMetaSchema() {
      const { $data, meta, schemaId } = this.opts;
      let _dataRefSchema = $dataRefSchema;
      if (schemaId === "id") {
        _dataRefSchema = { ...$dataRefSchema };
        _dataRefSchema.id = _dataRefSchema.$id;
        delete _dataRefSchema.$id;
      }
      if (meta && $data)
        this.addMetaSchema(_dataRefSchema, _dataRefSchema[schemaId], false);
    }
    defaultMeta() {
      const { meta, schemaId } = this.opts;
      return this.opts.defaultMeta = typeof meta == "object" ? meta[schemaId] || meta : undefined;
    }
    validate(schemaKeyRef, data) {
      let v;
      if (typeof schemaKeyRef == "string") {
        v = this.getSchema(schemaKeyRef);
        if (!v)
          throw new Error(`no schema with key or ref "${schemaKeyRef}"`);
      } else {
        v = this.compile(schemaKeyRef);
      }
      const valid = v(data);
      if (!("$async" in v))
        this.errors = v.errors;
      return valid;
    }
    compile(schema, _meta) {
      const sch = this._addSchema(schema, _meta);
      return sch.validate || this._compileSchemaEnv(sch);
    }
    compileAsync(schema, meta) {
      if (typeof this.opts.loadSchema != "function") {
        throw new Error("options.loadSchema should be a function");
      }
      const { loadSchema } = this.opts;
      return runCompileAsync.call(this, schema, meta);
      async function runCompileAsync(_schema, _meta) {
        await loadMetaSchema.call(this, _schema.$schema);
        const sch = this._addSchema(_schema, _meta);
        return sch.validate || _compileAsync.call(this, sch);
      }
      async function loadMetaSchema($ref) {
        if ($ref && !this.getSchema($ref)) {
          await runCompileAsync.call(this, { $ref }, true);
        }
      }
      async function _compileAsync(sch) {
        try {
          return this._compileSchemaEnv(sch);
        } catch (e) {
          if (!(e instanceof ref_error_1.default))
            throw e;
          checkLoaded.call(this, e);
          await loadMissingSchema.call(this, e.missingSchema);
          return _compileAsync.call(this, sch);
        }
      }
      function checkLoaded({ missingSchema: ref, missingRef }) {
        if (this.refs[ref]) {
          throw new Error(`AnySchema ${ref} is loaded but ${missingRef} cannot be resolved`);
        }
      }
      async function loadMissingSchema(ref) {
        const _schema = await _loadSchema.call(this, ref);
        if (!this.refs[ref])
          await loadMetaSchema.call(this, _schema.$schema);
        if (!this.refs[ref])
          this.addSchema(_schema, ref, meta);
      }
      async function _loadSchema(ref) {
        const p = this._loading[ref];
        if (p)
          return p;
        try {
          return await (this._loading[ref] = loadSchema(ref));
        } finally {
          delete this._loading[ref];
        }
      }
    }
    addSchema(schema, key, _meta, _validateSchema = this.opts.validateSchema) {
      if (Array.isArray(schema)) {
        for (const sch of schema)
          this.addSchema(sch, undefined, _meta, _validateSchema);
        return this;
      }
      let id;
      if (typeof schema === "object") {
        const { schemaId } = this.opts;
        id = schema[schemaId];
        if (id !== undefined && typeof id != "string") {
          throw new Error(`schema ${schemaId} must be string`);
        }
      }
      key = (0, resolve_1.normalizeId)(key || id);
      this._checkUnique(key);
      this.schemas[key] = this._addSchema(schema, _meta, key, _validateSchema, true);
      return this;
    }
    addMetaSchema(schema, key, _validateSchema = this.opts.validateSchema) {
      this.addSchema(schema, key, true, _validateSchema);
      return this;
    }
    validateSchema(schema, throwOrLogError) {
      if (typeof schema == "boolean")
        return true;
      let $schema;
      $schema = schema.$schema;
      if ($schema !== undefined && typeof $schema != "string") {
        throw new Error("$schema must be a string");
      }
      $schema = $schema || this.opts.defaultMeta || this.defaultMeta();
      if (!$schema) {
        this.logger.warn("meta-schema not available");
        this.errors = null;
        return true;
      }
      const valid = this.validate($schema, schema);
      if (!valid && throwOrLogError) {
        const message = "schema is invalid: " + this.errorsText();
        if (this.opts.validateSchema === "log")
          this.logger.error(message);
        else
          throw new Error(message);
      }
      return valid;
    }
    getSchema(keyRef) {
      let sch;
      while (typeof (sch = getSchEnv.call(this, keyRef)) == "string")
        keyRef = sch;
      if (sch === undefined) {
        const { schemaId } = this.opts;
        const root = new compile_1.SchemaEnv({ schema: {}, schemaId });
        sch = compile_1.resolveSchema.call(this, root, keyRef);
        if (!sch)
          return;
        this.refs[keyRef] = sch;
      }
      return sch.validate || this._compileSchemaEnv(sch);
    }
    removeSchema(schemaKeyRef) {
      if (schemaKeyRef instanceof RegExp) {
        this._removeAllSchemas(this.schemas, schemaKeyRef);
        this._removeAllSchemas(this.refs, schemaKeyRef);
        return this;
      }
      switch (typeof schemaKeyRef) {
        case "undefined":
          this._removeAllSchemas(this.schemas);
          this._removeAllSchemas(this.refs);
          this._cache.clear();
          return this;
        case "string": {
          const sch = getSchEnv.call(this, schemaKeyRef);
          if (typeof sch == "object")
            this._cache.delete(sch.schema);
          delete this.schemas[schemaKeyRef];
          delete this.refs[schemaKeyRef];
          return this;
        }
        case "object": {
          const cacheKey = schemaKeyRef;
          this._cache.delete(cacheKey);
          let id = schemaKeyRef[this.opts.schemaId];
          if (id) {
            id = (0, resolve_1.normalizeId)(id);
            delete this.schemas[id];
            delete this.refs[id];
          }
          return this;
        }
        default:
          throw new Error("ajv.removeSchema: invalid parameter");
      }
    }
    addVocabulary(definitions) {
      for (const def of definitions)
        this.addKeyword(def);
      return this;
    }
    addKeyword(kwdOrDef, def) {
      let keyword;
      if (typeof kwdOrDef == "string") {
        keyword = kwdOrDef;
        if (typeof def == "object") {
          this.logger.warn("these parameters are deprecated, see docs for addKeyword");
          def.keyword = keyword;
        }
      } else if (typeof kwdOrDef == "object" && def === undefined) {
        def = kwdOrDef;
        keyword = def.keyword;
        if (Array.isArray(keyword) && !keyword.length) {
          throw new Error("addKeywords: keyword must be string or non-empty array");
        }
      } else {
        throw new Error("invalid addKeywords parameters");
      }
      checkKeyword.call(this, keyword, def);
      if (!def) {
        (0, util_1.eachItem)(keyword, (kwd) => addRule.call(this, kwd));
        return this;
      }
      keywordMetaschema.call(this, def);
      const definition = {
        ...def,
        type: (0, dataType_1.getJSONTypes)(def.type),
        schemaType: (0, dataType_1.getJSONTypes)(def.schemaType)
      };
      (0, util_1.eachItem)(keyword, definition.type.length === 0 ? (k) => addRule.call(this, k, definition) : (k) => definition.type.forEach((t) => addRule.call(this, k, definition, t)));
      return this;
    }
    getKeyword(keyword) {
      const rule = this.RULES.all[keyword];
      return typeof rule == "object" ? rule.definition : !!rule;
    }
    removeKeyword(keyword) {
      const { RULES } = this;
      delete RULES.keywords[keyword];
      delete RULES.all[keyword];
      for (const group of RULES.rules) {
        const i = group.rules.findIndex((rule) => rule.keyword === keyword);
        if (i >= 0)
          group.rules.splice(i, 1);
      }
      return this;
    }
    addFormat(name, format) {
      if (typeof format == "string")
        format = new RegExp(format);
      this.formats[name] = format;
      return this;
    }
    errorsText(errors = this.errors, { separator = ", ", dataVar = "data" } = {}) {
      if (!errors || errors.length === 0)
        return "No errors";
      return errors.map((e) => `${dataVar}${e.instancePath} ${e.message}`).reduce((text, msg) => text + separator + msg);
    }
    $dataMetaSchema(metaSchema, keywordsJsonPointers) {
      const rules = this.RULES.all;
      metaSchema = JSON.parse(JSON.stringify(metaSchema));
      for (const jsonPointer of keywordsJsonPointers) {
        const segments = jsonPointer.split("/").slice(1);
        let keywords = metaSchema;
        for (const seg of segments)
          keywords = keywords[seg];
        for (const key in rules) {
          const rule = rules[key];
          if (typeof rule != "object")
            continue;
          const { $data } = rule.definition;
          const schema = keywords[key];
          if ($data && schema)
            keywords[key] = schemaOrData(schema);
        }
      }
      return metaSchema;
    }
    _removeAllSchemas(schemas, regex) {
      for (const keyRef in schemas) {
        const sch = schemas[keyRef];
        if (!regex || regex.test(keyRef)) {
          if (typeof sch == "string") {
            delete schemas[keyRef];
          } else if (sch && !sch.meta) {
            this._cache.delete(sch.schema);
            delete schemas[keyRef];
          }
        }
      }
    }
    _addSchema(schema, meta, baseId, validateSchema = this.opts.validateSchema, addSchema = this.opts.addUsedSchema) {
      let id;
      const { schemaId } = this.opts;
      if (typeof schema == "object") {
        id = schema[schemaId];
      } else {
        if (this.opts.jtd)
          throw new Error("schema must be object");
        else if (typeof schema != "boolean")
          throw new Error("schema must be object or boolean");
      }
      let sch = this._cache.get(schema);
      if (sch !== undefined)
        return sch;
      baseId = (0, resolve_1.normalizeId)(id || baseId);
      const localRefs = resolve_1.getSchemaRefs.call(this, schema, baseId);
      sch = new compile_1.SchemaEnv({ schema, schemaId, meta, baseId, localRefs });
      this._cache.set(sch.schema, sch);
      if (addSchema && !baseId.startsWith("#")) {
        if (baseId)
          this._checkUnique(baseId);
        this.refs[baseId] = sch;
      }
      if (validateSchema)
        this.validateSchema(schema, true);
      return sch;
    }
    _checkUnique(id) {
      if (this.schemas[id] || this.refs[id]) {
        throw new Error(`schema with key or id "${id}" already exists`);
      }
    }
    _compileSchemaEnv(sch) {
      if (sch.meta)
        this._compileMetaSchema(sch);
      else
        compile_1.compileSchema.call(this, sch);
      if (!sch.validate)
        throw new Error("ajv implementation error");
      return sch.validate;
    }
    _compileMetaSchema(sch) {
      const currentOpts = this.opts;
      this.opts = this._metaOpts;
      try {
        compile_1.compileSchema.call(this, sch);
      } finally {
        this.opts = currentOpts;
      }
    }
  }
  Ajv.ValidationError = validation_error_1.default;
  Ajv.MissingRefError = ref_error_1.default;
  exports.default = Ajv;
  function checkOptions(checkOpts, options, msg, log = "error") {
    for (const key in checkOpts) {
      const opt = key;
      if (opt in options)
        this.logger[log](`${msg}: option ${key}. ${checkOpts[opt]}`);
    }
  }
  function getSchEnv(keyRef) {
    keyRef = (0, resolve_1.normalizeId)(keyRef);
    return this.schemas[keyRef] || this.refs[keyRef];
  }
  function addInitialSchemas() {
    const optsSchemas = this.opts.schemas;
    if (!optsSchemas)
      return;
    if (Array.isArray(optsSchemas))
      this.addSchema(optsSchemas);
    else
      for (const key in optsSchemas)
        this.addSchema(optsSchemas[key], key);
  }
  function addInitialFormats() {
    for (const name in this.opts.formats) {
      const format = this.opts.formats[name];
      if (format)
        this.addFormat(name, format);
    }
  }
  function addInitialKeywords(defs) {
    if (Array.isArray(defs)) {
      this.addVocabulary(defs);
      return;
    }
    this.logger.warn("keywords option as map is deprecated, pass array");
    for (const keyword in defs) {
      const def = defs[keyword];
      if (!def.keyword)
        def.keyword = keyword;
      this.addKeyword(def);
    }
  }
  function getMetaSchemaOptions() {
    const metaOpts = { ...this.opts };
    for (const opt of META_IGNORE_OPTIONS)
      delete metaOpts[opt];
    return metaOpts;
  }
  var noLogs = { log() {}, warn() {}, error() {} };
  function getLogger(logger) {
    if (logger === false)
      return noLogs;
    if (logger === undefined)
      return console;
    if (logger.log && logger.warn && logger.error)
      return logger;
    throw new Error("logger must implement log, warn and error methods");
  }
  var KEYWORD_NAME = /^[a-z_$][a-z0-9_$:-]*$/i;
  function checkKeyword(keyword, def) {
    const { RULES } = this;
    (0, util_1.eachItem)(keyword, (kwd) => {
      if (RULES.keywords[kwd])
        throw new Error(`Keyword ${kwd} is already defined`);
      if (!KEYWORD_NAME.test(kwd))
        throw new Error(`Keyword ${kwd} has invalid name`);
    });
    if (!def)
      return;
    if (def.$data && !(("code" in def) || ("validate" in def))) {
      throw new Error('$data keyword must have "code" or "validate" function');
    }
  }
  function addRule(keyword, definition, dataType) {
    var _a;
    const post = definition === null || definition === undefined ? undefined : definition.post;
    if (dataType && post)
      throw new Error('keyword with "post" flag cannot have "type"');
    const { RULES } = this;
    let ruleGroup = post ? RULES.post : RULES.rules.find(({ type: t }) => t === dataType);
    if (!ruleGroup) {
      ruleGroup = { type: dataType, rules: [] };
      RULES.rules.push(ruleGroup);
    }
    RULES.keywords[keyword] = true;
    if (!definition)
      return;
    const rule = {
      keyword,
      definition: {
        ...definition,
        type: (0, dataType_1.getJSONTypes)(definition.type),
        schemaType: (0, dataType_1.getJSONTypes)(definition.schemaType)
      }
    };
    if (definition.before)
      addBeforeRule.call(this, ruleGroup, rule, definition.before);
    else
      ruleGroup.rules.push(rule);
    RULES.all[keyword] = rule;
    (_a = definition.implements) === null || _a === undefined || _a.forEach((kwd) => this.addKeyword(kwd));
  }
  function addBeforeRule(ruleGroup, rule, before) {
    const i = ruleGroup.rules.findIndex((_rule) => _rule.keyword === before);
    if (i >= 0) {
      ruleGroup.rules.splice(i, 0, rule);
    } else {
      ruleGroup.rules.push(rule);
      this.logger.warn(`rule ${before} is not defined`);
    }
  }
  function keywordMetaschema(def) {
    let { metaSchema } = def;
    if (metaSchema === undefined)
      return;
    if (def.$data && this.opts.$data)
      metaSchema = schemaOrData(metaSchema);
    def.validateSchema = this.compile(metaSchema, true);
  }
  var $dataRef = {
    $ref: "https://raw.githubusercontent.com/ajv-validator/ajv/master/lib/refs/data.json#"
  };
  function schemaOrData(schema) {
    return { anyOf: [schema, $dataRef] };
  }
});

// node_modules/ajv/dist/vocabularies/core/id.js
var require_id = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var def = {
    keyword: "id",
    code() {
      throw new Error('NOT SUPPORTED: keyword "id", use "$id" for schema ID');
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/core/ref.js
var require_ref = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.callRef = exports.getValidate = undefined;
  var ref_error_1 = require_ref_error();
  var code_1 = require_code2();
  var codegen_1 = require_codegen();
  var names_1 = require_names();
  var compile_1 = require_compile();
  var util_1 = require_util();
  var def = {
    keyword: "$ref",
    schemaType: "string",
    code(cxt) {
      const { gen, schema: $ref, it } = cxt;
      const { baseId, schemaEnv: env, validateName, opts, self } = it;
      const { root } = env;
      if (($ref === "#" || $ref === "#/") && baseId === root.baseId)
        return callRootRef();
      const schOrEnv = compile_1.resolveRef.call(self, root, baseId, $ref);
      if (schOrEnv === undefined)
        throw new ref_error_1.default(it.opts.uriResolver, baseId, $ref);
      if (schOrEnv instanceof compile_1.SchemaEnv)
        return callValidate(schOrEnv);
      return inlineRefSchema(schOrEnv);
      function callRootRef() {
        if (env === root)
          return callRef(cxt, validateName, env, env.$async);
        const rootName = gen.scopeValue("root", { ref: root });
        return callRef(cxt, (0, codegen_1._)`${rootName}.validate`, root, root.$async);
      }
      function callValidate(sch) {
        const v = getValidate(cxt, sch);
        callRef(cxt, v, sch, sch.$async);
      }
      function inlineRefSchema(sch) {
        const schName = gen.scopeValue("schema", opts.code.source === true ? { ref: sch, code: (0, codegen_1.stringify)(sch) } : { ref: sch });
        const valid = gen.name("valid");
        const schCxt = cxt.subschema({
          schema: sch,
          dataTypes: [],
          schemaPath: codegen_1.nil,
          topSchemaRef: schName,
          errSchemaPath: $ref
        }, valid);
        cxt.mergeEvaluated(schCxt);
        cxt.ok(valid);
      }
    }
  };
  function getValidate(cxt, sch) {
    const { gen } = cxt;
    return sch.validate ? gen.scopeValue("validate", { ref: sch.validate }) : (0, codegen_1._)`${gen.scopeValue("wrapper", { ref: sch })}.validate`;
  }
  exports.getValidate = getValidate;
  function callRef(cxt, v, sch, $async) {
    const { gen, it } = cxt;
    const { allErrors, schemaEnv: env, opts } = it;
    const passCxt = opts.passContext ? names_1.default.this : codegen_1.nil;
    if ($async)
      callAsyncRef();
    else
      callSyncRef();
    function callAsyncRef() {
      if (!env.$async)
        throw new Error("async schema referenced by sync schema");
      const valid = gen.let("valid");
      gen.try(() => {
        gen.code((0, codegen_1._)`await ${(0, code_1.callValidateCode)(cxt, v, passCxt)}`);
        addEvaluatedFrom(v);
        if (!allErrors)
          gen.assign(valid, true);
      }, (e) => {
        gen.if((0, codegen_1._)`!(${e} instanceof ${it.ValidationError})`, () => gen.throw(e));
        addErrorsFrom(e);
        if (!allErrors)
          gen.assign(valid, false);
      });
      cxt.ok(valid);
    }
    function callSyncRef() {
      cxt.result((0, code_1.callValidateCode)(cxt, v, passCxt), () => addEvaluatedFrom(v), () => addErrorsFrom(v));
    }
    function addErrorsFrom(source) {
      const errs = (0, codegen_1._)`${source}.errors`;
      gen.assign(names_1.default.vErrors, (0, codegen_1._)`${names_1.default.vErrors} === null ? ${errs} : ${names_1.default.vErrors}.concat(${errs})`);
      gen.assign(names_1.default.errors, (0, codegen_1._)`${names_1.default.vErrors}.length`);
    }
    function addEvaluatedFrom(source) {
      var _a;
      if (!it.opts.unevaluated)
        return;
      const schEvaluated = (_a = sch === null || sch === undefined ? undefined : sch.validate) === null || _a === undefined ? undefined : _a.evaluated;
      if (it.props !== true) {
        if (schEvaluated && !schEvaluated.dynamicProps) {
          if (schEvaluated.props !== undefined) {
            it.props = util_1.mergeEvaluated.props(gen, schEvaluated.props, it.props);
          }
        } else {
          const props = gen.var("props", (0, codegen_1._)`${source}.evaluated.props`);
          it.props = util_1.mergeEvaluated.props(gen, props, it.props, codegen_1.Name);
        }
      }
      if (it.items !== true) {
        if (schEvaluated && !schEvaluated.dynamicItems) {
          if (schEvaluated.items !== undefined) {
            it.items = util_1.mergeEvaluated.items(gen, schEvaluated.items, it.items);
          }
        } else {
          const items = gen.var("items", (0, codegen_1._)`${source}.evaluated.items`);
          it.items = util_1.mergeEvaluated.items(gen, items, it.items, codegen_1.Name);
        }
      }
    }
  }
  exports.callRef = callRef;
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/core/index.js
var require_core2 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var id_1 = require_id();
  var ref_1 = require_ref();
  var core = [
    "$schema",
    "$id",
    "$defs",
    "$vocabulary",
    { keyword: "$comment" },
    "definitions",
    id_1.default,
    ref_1.default
  ];
  exports.default = core;
});

// node_modules/ajv/dist/vocabularies/validation/limitNumber.js
var require_limitNumber = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var ops = codegen_1.operators;
  var KWDs = {
    maximum: { okStr: "<=", ok: ops.LTE, fail: ops.GT },
    minimum: { okStr: ">=", ok: ops.GTE, fail: ops.LT },
    exclusiveMaximum: { okStr: "<", ok: ops.LT, fail: ops.GTE },
    exclusiveMinimum: { okStr: ">", ok: ops.GT, fail: ops.LTE }
  };
  var error = {
    message: ({ keyword, schemaCode }) => (0, codegen_1.str)`must be ${KWDs[keyword].okStr} ${schemaCode}`,
    params: ({ keyword, schemaCode }) => (0, codegen_1._)`{comparison: ${KWDs[keyword].okStr}, limit: ${schemaCode}}`
  };
  var def = {
    keyword: Object.keys(KWDs),
    type: "number",
    schemaType: "number",
    $data: true,
    error,
    code(cxt) {
      const { keyword, data, schemaCode } = cxt;
      cxt.fail$data((0, codegen_1._)`${data} ${KWDs[keyword].fail} ${schemaCode} || isNaN(${data})`);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/multipleOf.js
var require_multipleOf = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var error = {
    message: ({ schemaCode }) => (0, codegen_1.str)`must be multiple of ${schemaCode}`,
    params: ({ schemaCode }) => (0, codegen_1._)`{multipleOf: ${schemaCode}}`
  };
  var def = {
    keyword: "multipleOf",
    type: "number",
    schemaType: "number",
    $data: true,
    error,
    code(cxt) {
      const { gen, data, schemaCode, it } = cxt;
      const prec = it.opts.multipleOfPrecision;
      const res = gen.let("res");
      const invalid = prec ? (0, codegen_1._)`Math.abs(Math.round(${res}) - ${res}) > 1e-${prec}` : (0, codegen_1._)`${res} !== parseInt(${res})`;
      cxt.fail$data((0, codegen_1._)`(${schemaCode} === 0 || (${res} = ${data}/${schemaCode}, ${invalid}))`);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/runtime/ucs2length.js
var require_ucs2length = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  function ucs2length(str) {
    const len = str.length;
    let length = 0;
    let pos = 0;
    let value;
    while (pos < len) {
      length++;
      value = str.charCodeAt(pos++);
      if (value >= 55296 && value <= 56319 && pos < len) {
        value = str.charCodeAt(pos);
        if ((value & 64512) === 56320)
          pos++;
      }
    }
    return length;
  }
  exports.default = ucs2length;
  ucs2length.code = 'require("ajv/dist/runtime/ucs2length").default';
});

// node_modules/ajv/dist/vocabularies/validation/limitLength.js
var require_limitLength = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var ucs2length_1 = require_ucs2length();
  var error = {
    message({ keyword, schemaCode }) {
      const comp = keyword === "maxLength" ? "more" : "fewer";
      return (0, codegen_1.str)`must NOT have ${comp} than ${schemaCode} characters`;
    },
    params: ({ schemaCode }) => (0, codegen_1._)`{limit: ${schemaCode}}`
  };
  var def = {
    keyword: ["maxLength", "minLength"],
    type: "string",
    schemaType: "number",
    $data: true,
    error,
    code(cxt) {
      const { keyword, data, schemaCode, it } = cxt;
      const op = keyword === "maxLength" ? codegen_1.operators.GT : codegen_1.operators.LT;
      const len = it.opts.unicode === false ? (0, codegen_1._)`${data}.length` : (0, codegen_1._)`${(0, util_1.useFunc)(cxt.gen, ucs2length_1.default)}(${data})`;
      cxt.fail$data((0, codegen_1._)`${len} ${op} ${schemaCode}`);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/pattern.js
var require_pattern = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var code_1 = require_code2();
  var util_1 = require_util();
  var codegen_1 = require_codegen();
  var error = {
    message: ({ schemaCode }) => (0, codegen_1.str)`must match pattern "${schemaCode}"`,
    params: ({ schemaCode }) => (0, codegen_1._)`{pattern: ${schemaCode}}`
  };
  var def = {
    keyword: "pattern",
    type: "string",
    schemaType: "string",
    $data: true,
    error,
    code(cxt) {
      const { gen, data, $data, schema, schemaCode, it } = cxt;
      const u = it.opts.unicodeRegExp ? "u" : "";
      if ($data) {
        const { regExp } = it.opts.code;
        const regExpCode = regExp.code === "new RegExp" ? (0, codegen_1._)`new RegExp` : (0, util_1.useFunc)(gen, regExp);
        const valid = gen.let("valid");
        gen.try(() => gen.assign(valid, (0, codegen_1._)`${regExpCode}(${schemaCode}, ${u}).test(${data})`), () => gen.assign(valid, false));
        cxt.fail$data((0, codegen_1._)`!${valid}`);
      } else {
        const regExp = (0, code_1.usePattern)(cxt, schema);
        cxt.fail$data((0, codegen_1._)`!${regExp}.test(${data})`);
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/limitProperties.js
var require_limitProperties = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var error = {
    message({ keyword, schemaCode }) {
      const comp = keyword === "maxProperties" ? "more" : "fewer";
      return (0, codegen_1.str)`must NOT have ${comp} than ${schemaCode} properties`;
    },
    params: ({ schemaCode }) => (0, codegen_1._)`{limit: ${schemaCode}}`
  };
  var def = {
    keyword: ["maxProperties", "minProperties"],
    type: "object",
    schemaType: "number",
    $data: true,
    error,
    code(cxt) {
      const { keyword, data, schemaCode } = cxt;
      const op = keyword === "maxProperties" ? codegen_1.operators.GT : codegen_1.operators.LT;
      cxt.fail$data((0, codegen_1._)`Object.keys(${data}).length ${op} ${schemaCode}`);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/required.js
var require_required = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var code_1 = require_code2();
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var error = {
    message: ({ params: { missingProperty } }) => (0, codegen_1.str)`must have required property '${missingProperty}'`,
    params: ({ params: { missingProperty } }) => (0, codegen_1._)`{missingProperty: ${missingProperty}}`
  };
  var def = {
    keyword: "required",
    type: "object",
    schemaType: "array",
    $data: true,
    error,
    code(cxt) {
      const { gen, schema, schemaCode, data, $data, it } = cxt;
      const { opts } = it;
      if (!$data && schema.length === 0)
        return;
      const useLoop = schema.length >= opts.loopRequired;
      if (it.allErrors)
        allErrorsMode();
      else
        exitOnErrorMode();
      if (opts.strictRequired) {
        const props = cxt.parentSchema.properties;
        const { definedProperties } = cxt.it;
        for (const requiredKey of schema) {
          if ((props === null || props === undefined ? undefined : props[requiredKey]) === undefined && !definedProperties.has(requiredKey)) {
            const schemaPath = it.schemaEnv.baseId + it.errSchemaPath;
            const msg = `required property "${requiredKey}" is not defined at "${schemaPath}" (strictRequired)`;
            (0, util_1.checkStrictMode)(it, msg, it.opts.strictRequired);
          }
        }
      }
      function allErrorsMode() {
        if (useLoop || $data) {
          cxt.block$data(codegen_1.nil, loopAllRequired);
        } else {
          for (const prop of schema) {
            (0, code_1.checkReportMissingProp)(cxt, prop);
          }
        }
      }
      function exitOnErrorMode() {
        const missing = gen.let("missing");
        if (useLoop || $data) {
          const valid = gen.let("valid", true);
          cxt.block$data(valid, () => loopUntilMissing(missing, valid));
          cxt.ok(valid);
        } else {
          gen.if((0, code_1.checkMissingProp)(cxt, schema, missing));
          (0, code_1.reportMissingProp)(cxt, missing);
          gen.else();
        }
      }
      function loopAllRequired() {
        gen.forOf("prop", schemaCode, (prop) => {
          cxt.setParams({ missingProperty: prop });
          gen.if((0, code_1.noPropertyInData)(gen, data, prop, opts.ownProperties), () => cxt.error());
        });
      }
      function loopUntilMissing(missing, valid) {
        cxt.setParams({ missingProperty: missing });
        gen.forOf(missing, schemaCode, () => {
          gen.assign(valid, (0, code_1.propertyInData)(gen, data, missing, opts.ownProperties));
          gen.if((0, codegen_1.not)(valid), () => {
            cxt.error();
            gen.break();
          });
        }, codegen_1.nil);
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/limitItems.js
var require_limitItems = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var error = {
    message({ keyword, schemaCode }) {
      const comp = keyword === "maxItems" ? "more" : "fewer";
      return (0, codegen_1.str)`must NOT have ${comp} than ${schemaCode} items`;
    },
    params: ({ schemaCode }) => (0, codegen_1._)`{limit: ${schemaCode}}`
  };
  var def = {
    keyword: ["maxItems", "minItems"],
    type: "array",
    schemaType: "number",
    $data: true,
    error,
    code(cxt) {
      const { keyword, data, schemaCode } = cxt;
      const op = keyword === "maxItems" ? codegen_1.operators.GT : codegen_1.operators.LT;
      cxt.fail$data((0, codegen_1._)`${data}.length ${op} ${schemaCode}`);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/runtime/equal.js
var require_equal = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var equal = require_fast_deep_equal();
  equal.code = 'require("ajv/dist/runtime/equal").default';
  exports.default = equal;
});

// node_modules/ajv/dist/vocabularies/validation/uniqueItems.js
var require_uniqueItems = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var dataType_1 = require_dataType();
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var equal_1 = require_equal();
  var error = {
    message: ({ params: { i, j } }) => (0, codegen_1.str)`must NOT have duplicate items (items ## ${j} and ${i} are identical)`,
    params: ({ params: { i, j } }) => (0, codegen_1._)`{i: ${i}, j: ${j}}`
  };
  var def = {
    keyword: "uniqueItems",
    type: "array",
    schemaType: "boolean",
    $data: true,
    error,
    code(cxt) {
      const { gen, data, $data, schema, parentSchema, schemaCode, it } = cxt;
      if (!$data && !schema)
        return;
      const valid = gen.let("valid");
      const itemTypes = parentSchema.items ? (0, dataType_1.getSchemaTypes)(parentSchema.items) : [];
      cxt.block$data(valid, validateUniqueItems, (0, codegen_1._)`${schemaCode} === false`);
      cxt.ok(valid);
      function validateUniqueItems() {
        const i = gen.let("i", (0, codegen_1._)`${data}.length`);
        const j = gen.let("j");
        cxt.setParams({ i, j });
        gen.assign(valid, true);
        gen.if((0, codegen_1._)`${i} > 1`, () => (canOptimize() ? loopN : loopN2)(i, j));
      }
      function canOptimize() {
        return itemTypes.length > 0 && !itemTypes.some((t) => t === "object" || t === "array");
      }
      function loopN(i, j) {
        const item = gen.name("item");
        const wrongType = (0, dataType_1.checkDataTypes)(itemTypes, item, it.opts.strictNumbers, dataType_1.DataType.Wrong);
        const indices = gen.const("indices", (0, codegen_1._)`{}`);
        gen.for((0, codegen_1._)`;${i}--;`, () => {
          gen.let(item, (0, codegen_1._)`${data}[${i}]`);
          gen.if(wrongType, (0, codegen_1._)`continue`);
          if (itemTypes.length > 1)
            gen.if((0, codegen_1._)`typeof ${item} == "string"`, (0, codegen_1._)`${item} += "_"`);
          gen.if((0, codegen_1._)`typeof ${indices}[${item}] == "number"`, () => {
            gen.assign(j, (0, codegen_1._)`${indices}[${item}]`);
            cxt.error();
            gen.assign(valid, false).break();
          }).code((0, codegen_1._)`${indices}[${item}] = ${i}`);
        });
      }
      function loopN2(i, j) {
        const eql = (0, util_1.useFunc)(gen, equal_1.default);
        const outer = gen.name("outer");
        gen.label(outer).for((0, codegen_1._)`;${i}--;`, () => gen.for((0, codegen_1._)`${j} = ${i}; ${j}--;`, () => gen.if((0, codegen_1._)`${eql}(${data}[${i}], ${data}[${j}])`, () => {
          cxt.error();
          gen.assign(valid, false).break(outer);
        })));
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/const.js
var require_const = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var equal_1 = require_equal();
  var error = {
    message: "must be equal to constant",
    params: ({ schemaCode }) => (0, codegen_1._)`{allowedValue: ${schemaCode}}`
  };
  var def = {
    keyword: "const",
    $data: true,
    error,
    code(cxt) {
      const { gen, data, $data, schemaCode, schema } = cxt;
      if ($data || schema && typeof schema == "object") {
        cxt.fail$data((0, codegen_1._)`!${(0, util_1.useFunc)(gen, equal_1.default)}(${data}, ${schemaCode})`);
      } else {
        cxt.fail((0, codegen_1._)`${schema} !== ${data}`);
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/enum.js
var require_enum = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var equal_1 = require_equal();
  var error = {
    message: "must be equal to one of the allowed values",
    params: ({ schemaCode }) => (0, codegen_1._)`{allowedValues: ${schemaCode}}`
  };
  var def = {
    keyword: "enum",
    schemaType: "array",
    $data: true,
    error,
    code(cxt) {
      const { gen, data, $data, schema, schemaCode, it } = cxt;
      if (!$data && schema.length === 0)
        throw new Error("enum must have non-empty array");
      const useLoop = schema.length >= it.opts.loopEnum;
      let eql;
      const getEql = () => eql !== null && eql !== undefined ? eql : eql = (0, util_1.useFunc)(gen, equal_1.default);
      let valid;
      if (useLoop || $data) {
        valid = gen.let("valid");
        cxt.block$data(valid, loopEnum);
      } else {
        if (!Array.isArray(schema))
          throw new Error("ajv implementation error");
        const vSchema = gen.const("vSchema", schemaCode);
        valid = (0, codegen_1.or)(...schema.map((_x, i) => equalCode(vSchema, i)));
      }
      cxt.pass(valid);
      function loopEnum() {
        gen.assign(valid, false);
        gen.forOf("v", schemaCode, (v) => gen.if((0, codegen_1._)`${getEql()}(${data}, ${v})`, () => gen.assign(valid, true).break()));
      }
      function equalCode(vSchema, i) {
        const sch = schema[i];
        return typeof sch === "object" && sch !== null ? (0, codegen_1._)`${getEql()}(${data}, ${vSchema}[${i}])` : (0, codegen_1._)`${data} === ${sch}`;
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/validation/index.js
var require_validation = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var limitNumber_1 = require_limitNumber();
  var multipleOf_1 = require_multipleOf();
  var limitLength_1 = require_limitLength();
  var pattern_1 = require_pattern();
  var limitProperties_1 = require_limitProperties();
  var required_1 = require_required();
  var limitItems_1 = require_limitItems();
  var uniqueItems_1 = require_uniqueItems();
  var const_1 = require_const();
  var enum_1 = require_enum();
  var validation = [
    limitNumber_1.default,
    multipleOf_1.default,
    limitLength_1.default,
    pattern_1.default,
    limitProperties_1.default,
    required_1.default,
    limitItems_1.default,
    uniqueItems_1.default,
    { keyword: "type", schemaType: ["string", "array"] },
    { keyword: "nullable", schemaType: "boolean" },
    const_1.default,
    enum_1.default
  ];
  exports.default = validation;
});

// node_modules/ajv/dist/vocabularies/applicator/additionalItems.js
var require_additionalItems = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.validateAdditionalItems = undefined;
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var error = {
    message: ({ params: { len } }) => (0, codegen_1.str)`must NOT have more than ${len} items`,
    params: ({ params: { len } }) => (0, codegen_1._)`{limit: ${len}}`
  };
  var def = {
    keyword: "additionalItems",
    type: "array",
    schemaType: ["boolean", "object"],
    before: "uniqueItems",
    error,
    code(cxt) {
      const { parentSchema, it } = cxt;
      const { items } = parentSchema;
      if (!Array.isArray(items)) {
        (0, util_1.checkStrictMode)(it, '"additionalItems" is ignored when "items" is not an array of schemas');
        return;
      }
      validateAdditionalItems(cxt, items);
    }
  };
  function validateAdditionalItems(cxt, items) {
    const { gen, schema, data, keyword, it } = cxt;
    it.items = true;
    const len = gen.const("len", (0, codegen_1._)`${data}.length`);
    if (schema === false) {
      cxt.setParams({ len: items.length });
      cxt.pass((0, codegen_1._)`${len} <= ${items.length}`);
    } else if (typeof schema == "object" && !(0, util_1.alwaysValidSchema)(it, schema)) {
      const valid = gen.var("valid", (0, codegen_1._)`${len} <= ${items.length}`);
      gen.if((0, codegen_1.not)(valid), () => validateItems(valid));
      cxt.ok(valid);
    }
    function validateItems(valid) {
      gen.forRange("i", items.length, len, (i) => {
        cxt.subschema({ keyword, dataProp: i, dataPropType: util_1.Type.Num }, valid);
        if (!it.allErrors)
          gen.if((0, codegen_1.not)(valid), () => gen.break());
      });
    }
  }
  exports.validateAdditionalItems = validateAdditionalItems;
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/items.js
var require_items = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.validateTuple = undefined;
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var code_1 = require_code2();
  var def = {
    keyword: "items",
    type: "array",
    schemaType: ["object", "array", "boolean"],
    before: "uniqueItems",
    code(cxt) {
      const { schema, it } = cxt;
      if (Array.isArray(schema))
        return validateTuple(cxt, "additionalItems", schema);
      it.items = true;
      if ((0, util_1.alwaysValidSchema)(it, schema))
        return;
      cxt.ok((0, code_1.validateArray)(cxt));
    }
  };
  function validateTuple(cxt, extraItems, schArr = cxt.schema) {
    const { gen, parentSchema, data, keyword, it } = cxt;
    checkStrictTuple(parentSchema);
    if (it.opts.unevaluated && schArr.length && it.items !== true) {
      it.items = util_1.mergeEvaluated.items(gen, schArr.length, it.items);
    }
    const valid = gen.name("valid");
    const len = gen.const("len", (0, codegen_1._)`${data}.length`);
    schArr.forEach((sch, i) => {
      if ((0, util_1.alwaysValidSchema)(it, sch))
        return;
      gen.if((0, codegen_1._)`${len} > ${i}`, () => cxt.subschema({
        keyword,
        schemaProp: i,
        dataProp: i
      }, valid));
      cxt.ok(valid);
    });
    function checkStrictTuple(sch) {
      const { opts, errSchemaPath } = it;
      const l = schArr.length;
      const fullTuple = l === sch.minItems && (l === sch.maxItems || sch[extraItems] === false);
      if (opts.strictTuples && !fullTuple) {
        const msg = `"${keyword}" is ${l}-tuple, but minItems or maxItems/${extraItems} are not specified or different at path "${errSchemaPath}"`;
        (0, util_1.checkStrictMode)(it, msg, opts.strictTuples);
      }
    }
  }
  exports.validateTuple = validateTuple;
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/prefixItems.js
var require_prefixItems = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var items_1 = require_items();
  var def = {
    keyword: "prefixItems",
    type: "array",
    schemaType: ["array"],
    before: "uniqueItems",
    code: (cxt) => (0, items_1.validateTuple)(cxt, "items")
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/items2020.js
var require_items2020 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var code_1 = require_code2();
  var additionalItems_1 = require_additionalItems();
  var error = {
    message: ({ params: { len } }) => (0, codegen_1.str)`must NOT have more than ${len} items`,
    params: ({ params: { len } }) => (0, codegen_1._)`{limit: ${len}}`
  };
  var def = {
    keyword: "items",
    type: "array",
    schemaType: ["object", "boolean"],
    before: "uniqueItems",
    error,
    code(cxt) {
      const { schema, parentSchema, it } = cxt;
      const { prefixItems } = parentSchema;
      it.items = true;
      if ((0, util_1.alwaysValidSchema)(it, schema))
        return;
      if (prefixItems)
        (0, additionalItems_1.validateAdditionalItems)(cxt, prefixItems);
      else
        cxt.ok((0, code_1.validateArray)(cxt));
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/contains.js
var require_contains = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var error = {
    message: ({ params: { min, max } }) => max === undefined ? (0, codegen_1.str)`must contain at least ${min} valid item(s)` : (0, codegen_1.str)`must contain at least ${min} and no more than ${max} valid item(s)`,
    params: ({ params: { min, max } }) => max === undefined ? (0, codegen_1._)`{minContains: ${min}}` : (0, codegen_1._)`{minContains: ${min}, maxContains: ${max}}`
  };
  var def = {
    keyword: "contains",
    type: "array",
    schemaType: ["object", "boolean"],
    before: "uniqueItems",
    trackErrors: true,
    error,
    code(cxt) {
      const { gen, schema, parentSchema, data, it } = cxt;
      let min;
      let max;
      const { minContains, maxContains } = parentSchema;
      if (it.opts.next) {
        min = minContains === undefined ? 1 : minContains;
        max = maxContains;
      } else {
        min = 1;
      }
      const len = gen.const("len", (0, codegen_1._)`${data}.length`);
      cxt.setParams({ min, max });
      if (max === undefined && min === 0) {
        (0, util_1.checkStrictMode)(it, `"minContains" == 0 without "maxContains": "contains" keyword ignored`);
        return;
      }
      if (max !== undefined && min > max) {
        (0, util_1.checkStrictMode)(it, `"minContains" > "maxContains" is always invalid`);
        cxt.fail();
        return;
      }
      if ((0, util_1.alwaysValidSchema)(it, schema)) {
        let cond = (0, codegen_1._)`${len} >= ${min}`;
        if (max !== undefined)
          cond = (0, codegen_1._)`${cond} && ${len} <= ${max}`;
        cxt.pass(cond);
        return;
      }
      it.items = true;
      const valid = gen.name("valid");
      if (max === undefined && min === 1) {
        validateItems(valid, () => gen.if(valid, () => gen.break()));
      } else if (min === 0) {
        gen.let(valid, true);
        if (max !== undefined)
          gen.if((0, codegen_1._)`${data}.length > 0`, validateItemsWithCount);
      } else {
        gen.let(valid, false);
        validateItemsWithCount();
      }
      cxt.result(valid, () => cxt.reset());
      function validateItemsWithCount() {
        const schValid = gen.name("_valid");
        const count = gen.let("count", 0);
        validateItems(schValid, () => gen.if(schValid, () => checkLimits(count)));
      }
      function validateItems(_valid, block) {
        gen.forRange("i", 0, len, (i) => {
          cxt.subschema({
            keyword: "contains",
            dataProp: i,
            dataPropType: util_1.Type.Num,
            compositeRule: true
          }, _valid);
          block();
        });
      }
      function checkLimits(count) {
        gen.code((0, codegen_1._)`${count}++`);
        if (max === undefined) {
          gen.if((0, codegen_1._)`${count} >= ${min}`, () => gen.assign(valid, true).break());
        } else {
          gen.if((0, codegen_1._)`${count} > ${max}`, () => gen.assign(valid, false).break());
          if (min === 1)
            gen.assign(valid, true);
          else
            gen.if((0, codegen_1._)`${count} >= ${min}`, () => gen.assign(valid, true));
        }
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/dependencies.js
var require_dependencies = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.validateSchemaDeps = exports.validatePropertyDeps = exports.error = undefined;
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var code_1 = require_code2();
  exports.error = {
    message: ({ params: { property, depsCount, deps } }) => {
      const property_ies = depsCount === 1 ? "property" : "properties";
      return (0, codegen_1.str)`must have ${property_ies} ${deps} when property ${property} is present`;
    },
    params: ({ params: { property, depsCount, deps, missingProperty } }) => (0, codegen_1._)`{property: ${property},
    missingProperty: ${missingProperty},
    depsCount: ${depsCount},
    deps: ${deps}}`
  };
  var def = {
    keyword: "dependencies",
    type: "object",
    schemaType: "object",
    error: exports.error,
    code(cxt) {
      const [propDeps, schDeps] = splitDependencies(cxt);
      validatePropertyDeps(cxt, propDeps);
      validateSchemaDeps(cxt, schDeps);
    }
  };
  function splitDependencies({ schema }) {
    const propertyDeps = {};
    const schemaDeps = {};
    for (const key in schema) {
      if (key === "__proto__")
        continue;
      const deps = Array.isArray(schema[key]) ? propertyDeps : schemaDeps;
      deps[key] = schema[key];
    }
    return [propertyDeps, schemaDeps];
  }
  function validatePropertyDeps(cxt, propertyDeps = cxt.schema) {
    const { gen, data, it } = cxt;
    if (Object.keys(propertyDeps).length === 0)
      return;
    const missing = gen.let("missing");
    for (const prop in propertyDeps) {
      const deps = propertyDeps[prop];
      if (deps.length === 0)
        continue;
      const hasProperty = (0, code_1.propertyInData)(gen, data, prop, it.opts.ownProperties);
      cxt.setParams({
        property: prop,
        depsCount: deps.length,
        deps: deps.join(", ")
      });
      if (it.allErrors) {
        gen.if(hasProperty, () => {
          for (const depProp of deps) {
            (0, code_1.checkReportMissingProp)(cxt, depProp);
          }
        });
      } else {
        gen.if((0, codegen_1._)`${hasProperty} && (${(0, code_1.checkMissingProp)(cxt, deps, missing)})`);
        (0, code_1.reportMissingProp)(cxt, missing);
        gen.else();
      }
    }
  }
  exports.validatePropertyDeps = validatePropertyDeps;
  function validateSchemaDeps(cxt, schemaDeps = cxt.schema) {
    const { gen, data, keyword, it } = cxt;
    const valid = gen.name("valid");
    for (const prop in schemaDeps) {
      if ((0, util_1.alwaysValidSchema)(it, schemaDeps[prop]))
        continue;
      gen.if((0, code_1.propertyInData)(gen, data, prop, it.opts.ownProperties), () => {
        const schCxt = cxt.subschema({ keyword, schemaProp: prop }, valid);
        cxt.mergeValidEvaluated(schCxt, valid);
      }, () => gen.var(valid, true));
      cxt.ok(valid);
    }
  }
  exports.validateSchemaDeps = validateSchemaDeps;
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/propertyNames.js
var require_propertyNames = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var error = {
    message: "property name must be valid",
    params: ({ params }) => (0, codegen_1._)`{propertyName: ${params.propertyName}}`
  };
  var def = {
    keyword: "propertyNames",
    type: "object",
    schemaType: ["object", "boolean"],
    error,
    code(cxt) {
      const { gen, schema, data, it } = cxt;
      if ((0, util_1.alwaysValidSchema)(it, schema))
        return;
      const valid = gen.name("valid");
      gen.forIn("key", data, (key) => {
        cxt.setParams({ propertyName: key });
        cxt.subschema({
          keyword: "propertyNames",
          data: key,
          dataTypes: ["string"],
          propertyName: key,
          compositeRule: true
        }, valid);
        gen.if((0, codegen_1.not)(valid), () => {
          cxt.error(true);
          if (!it.allErrors)
            gen.break();
        });
      });
      cxt.ok(valid);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/additionalProperties.js
var require_additionalProperties = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var code_1 = require_code2();
  var codegen_1 = require_codegen();
  var names_1 = require_names();
  var util_1 = require_util();
  var error = {
    message: "must NOT have additional properties",
    params: ({ params }) => (0, codegen_1._)`{additionalProperty: ${params.additionalProperty}}`
  };
  var def = {
    keyword: "additionalProperties",
    type: ["object"],
    schemaType: ["boolean", "object"],
    allowUndefined: true,
    trackErrors: true,
    error,
    code(cxt) {
      const { gen, schema, parentSchema, data, errsCount, it } = cxt;
      if (!errsCount)
        throw new Error("ajv implementation error");
      const { allErrors, opts } = it;
      it.props = true;
      if (opts.removeAdditional !== "all" && (0, util_1.alwaysValidSchema)(it, schema))
        return;
      const props = (0, code_1.allSchemaProperties)(parentSchema.properties);
      const patProps = (0, code_1.allSchemaProperties)(parentSchema.patternProperties);
      checkAdditionalProperties();
      cxt.ok((0, codegen_1._)`${errsCount} === ${names_1.default.errors}`);
      function checkAdditionalProperties() {
        gen.forIn("key", data, (key) => {
          if (!props.length && !patProps.length)
            additionalPropertyCode(key);
          else
            gen.if(isAdditional(key), () => additionalPropertyCode(key));
        });
      }
      function isAdditional(key) {
        let definedProp;
        if (props.length > 8) {
          const propsSchema = (0, util_1.schemaRefOrVal)(it, parentSchema.properties, "properties");
          definedProp = (0, code_1.isOwnProperty)(gen, propsSchema, key);
        } else if (props.length) {
          definedProp = (0, codegen_1.or)(...props.map((p) => (0, codegen_1._)`${key} === ${p}`));
        } else {
          definedProp = codegen_1.nil;
        }
        if (patProps.length) {
          definedProp = (0, codegen_1.or)(definedProp, ...patProps.map((p) => (0, codegen_1._)`${(0, code_1.usePattern)(cxt, p)}.test(${key})`));
        }
        return (0, codegen_1.not)(definedProp);
      }
      function deleteAdditional(key) {
        gen.code((0, codegen_1._)`delete ${data}[${key}]`);
      }
      function additionalPropertyCode(key) {
        if (opts.removeAdditional === "all" || opts.removeAdditional && schema === false) {
          deleteAdditional(key);
          return;
        }
        if (schema === false) {
          cxt.setParams({ additionalProperty: key });
          cxt.error();
          if (!allErrors)
            gen.break();
          return;
        }
        if (typeof schema == "object" && !(0, util_1.alwaysValidSchema)(it, schema)) {
          const valid = gen.name("valid");
          if (opts.removeAdditional === "failing") {
            applyAdditionalSchema(key, valid, false);
            gen.if((0, codegen_1.not)(valid), () => {
              cxt.reset();
              deleteAdditional(key);
            });
          } else {
            applyAdditionalSchema(key, valid);
            if (!allErrors)
              gen.if((0, codegen_1.not)(valid), () => gen.break());
          }
        }
      }
      function applyAdditionalSchema(key, valid, errors) {
        const subschema = {
          keyword: "additionalProperties",
          dataProp: key,
          dataPropType: util_1.Type.Str
        };
        if (errors === false) {
          Object.assign(subschema, {
            compositeRule: true,
            createErrors: false,
            allErrors: false
          });
        }
        cxt.subschema(subschema, valid);
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/properties.js
var require_properties = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var validate_1 = require_validate();
  var code_1 = require_code2();
  var util_1 = require_util();
  var additionalProperties_1 = require_additionalProperties();
  var def = {
    keyword: "properties",
    type: "object",
    schemaType: "object",
    code(cxt) {
      const { gen, schema, parentSchema, data, it } = cxt;
      if (it.opts.removeAdditional === "all" && parentSchema.additionalProperties === undefined) {
        additionalProperties_1.default.code(new validate_1.KeywordCxt(it, additionalProperties_1.default, "additionalProperties"));
      }
      const allProps = (0, code_1.allSchemaProperties)(schema);
      for (const prop of allProps) {
        it.definedProperties.add(prop);
      }
      if (it.opts.unevaluated && allProps.length && it.props !== true) {
        it.props = util_1.mergeEvaluated.props(gen, (0, util_1.toHash)(allProps), it.props);
      }
      const properties = allProps.filter((p) => !(0, util_1.alwaysValidSchema)(it, schema[p]));
      if (properties.length === 0)
        return;
      const valid = gen.name("valid");
      for (const prop of properties) {
        if (hasDefault(prop)) {
          applyPropertySchema(prop);
        } else {
          gen.if((0, code_1.propertyInData)(gen, data, prop, it.opts.ownProperties));
          applyPropertySchema(prop);
          if (!it.allErrors)
            gen.else().var(valid, true);
          gen.endIf();
        }
        cxt.it.definedProperties.add(prop);
        cxt.ok(valid);
      }
      function hasDefault(prop) {
        return it.opts.useDefaults && !it.compositeRule && schema[prop].default !== undefined;
      }
      function applyPropertySchema(prop) {
        cxt.subschema({
          keyword: "properties",
          schemaProp: prop,
          dataProp: prop
        }, valid);
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/patternProperties.js
var require_patternProperties = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var code_1 = require_code2();
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var util_2 = require_util();
  var def = {
    keyword: "patternProperties",
    type: "object",
    schemaType: "object",
    code(cxt) {
      const { gen, schema, data, parentSchema, it } = cxt;
      const { opts } = it;
      const patterns = (0, code_1.allSchemaProperties)(schema);
      const alwaysValidPatterns = patterns.filter((p) => (0, util_1.alwaysValidSchema)(it, schema[p]));
      if (patterns.length === 0 || alwaysValidPatterns.length === patterns.length && (!it.opts.unevaluated || it.props === true)) {
        return;
      }
      const checkProperties = opts.strictSchema && !opts.allowMatchingProperties && parentSchema.properties;
      const valid = gen.name("valid");
      if (it.props !== true && !(it.props instanceof codegen_1.Name)) {
        it.props = (0, util_2.evaluatedPropsToName)(gen, it.props);
      }
      const { props } = it;
      validatePatternProperties();
      function validatePatternProperties() {
        for (const pat of patterns) {
          if (checkProperties)
            checkMatchingProperties(pat);
          if (it.allErrors) {
            validateProperties(pat);
          } else {
            gen.var(valid, true);
            validateProperties(pat);
            gen.if(valid);
          }
        }
      }
      function checkMatchingProperties(pat) {
        for (const prop in checkProperties) {
          if (new RegExp(pat).test(prop)) {
            (0, util_1.checkStrictMode)(it, `property ${prop} matches pattern ${pat} (use allowMatchingProperties)`);
          }
        }
      }
      function validateProperties(pat) {
        gen.forIn("key", data, (key) => {
          gen.if((0, codegen_1._)`${(0, code_1.usePattern)(cxt, pat)}.test(${key})`, () => {
            const alwaysValid = alwaysValidPatterns.includes(pat);
            if (!alwaysValid) {
              cxt.subschema({
                keyword: "patternProperties",
                schemaProp: pat,
                dataProp: key,
                dataPropType: util_2.Type.Str
              }, valid);
            }
            if (it.opts.unevaluated && props !== true) {
              gen.assign((0, codegen_1._)`${props}[${key}]`, true);
            } else if (!alwaysValid && !it.allErrors) {
              gen.if((0, codegen_1.not)(valid), () => gen.break());
            }
          });
        });
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/not.js
var require_not = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var util_1 = require_util();
  var def = {
    keyword: "not",
    schemaType: ["object", "boolean"],
    trackErrors: true,
    code(cxt) {
      const { gen, schema, it } = cxt;
      if ((0, util_1.alwaysValidSchema)(it, schema)) {
        cxt.fail();
        return;
      }
      const valid = gen.name("valid");
      cxt.subschema({
        keyword: "not",
        compositeRule: true,
        createErrors: false,
        allErrors: false
      }, valid);
      cxt.failResult(valid, () => cxt.reset(), () => cxt.error());
    },
    error: { message: "must NOT be valid" }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/anyOf.js
var require_anyOf = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var code_1 = require_code2();
  var def = {
    keyword: "anyOf",
    schemaType: "array",
    trackErrors: true,
    code: code_1.validateUnion,
    error: { message: "must match a schema in anyOf" }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/oneOf.js
var require_oneOf = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var error = {
    message: "must match exactly one schema in oneOf",
    params: ({ params }) => (0, codegen_1._)`{passingSchemas: ${params.passing}}`
  };
  var def = {
    keyword: "oneOf",
    schemaType: "array",
    trackErrors: true,
    error,
    code(cxt) {
      const { gen, schema, parentSchema, it } = cxt;
      if (!Array.isArray(schema))
        throw new Error("ajv implementation error");
      if (it.opts.discriminator && parentSchema.discriminator)
        return;
      const schArr = schema;
      const valid = gen.let("valid", false);
      const passing = gen.let("passing", null);
      const schValid = gen.name("_valid");
      cxt.setParams({ passing });
      gen.block(validateOneOf);
      cxt.result(valid, () => cxt.reset(), () => cxt.error(true));
      function validateOneOf() {
        schArr.forEach((sch, i) => {
          let schCxt;
          if ((0, util_1.alwaysValidSchema)(it, sch)) {
            gen.var(schValid, true);
          } else {
            schCxt = cxt.subschema({
              keyword: "oneOf",
              schemaProp: i,
              compositeRule: true
            }, schValid);
          }
          if (i > 0) {
            gen.if((0, codegen_1._)`${schValid} && ${valid}`).assign(valid, false).assign(passing, (0, codegen_1._)`[${passing}, ${i}]`).else();
          }
          gen.if(schValid, () => {
            gen.assign(valid, true);
            gen.assign(passing, i);
            if (schCxt)
              cxt.mergeEvaluated(schCxt, codegen_1.Name);
          });
        });
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/allOf.js
var require_allOf = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var util_1 = require_util();
  var def = {
    keyword: "allOf",
    schemaType: "array",
    code(cxt) {
      const { gen, schema, it } = cxt;
      if (!Array.isArray(schema))
        throw new Error("ajv implementation error");
      const valid = gen.name("valid");
      schema.forEach((sch, i) => {
        if ((0, util_1.alwaysValidSchema)(it, sch))
          return;
        const schCxt = cxt.subschema({ keyword: "allOf", schemaProp: i }, valid);
        cxt.ok(valid);
        cxt.mergeEvaluated(schCxt);
      });
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/if.js
var require_if = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var util_1 = require_util();
  var error = {
    message: ({ params }) => (0, codegen_1.str)`must match "${params.ifClause}" schema`,
    params: ({ params }) => (0, codegen_1._)`{failingKeyword: ${params.ifClause}}`
  };
  var def = {
    keyword: "if",
    schemaType: ["object", "boolean"],
    trackErrors: true,
    error,
    code(cxt) {
      const { gen, parentSchema, it } = cxt;
      if (parentSchema.then === undefined && parentSchema.else === undefined) {
        (0, util_1.checkStrictMode)(it, '"if" without "then" and "else" is ignored');
      }
      const hasThen = hasSchema(it, "then");
      const hasElse = hasSchema(it, "else");
      if (!hasThen && !hasElse)
        return;
      const valid = gen.let("valid", true);
      const schValid = gen.name("_valid");
      validateIf();
      cxt.reset();
      if (hasThen && hasElse) {
        const ifClause = gen.let("ifClause");
        cxt.setParams({ ifClause });
        gen.if(schValid, validateClause("then", ifClause), validateClause("else", ifClause));
      } else if (hasThen) {
        gen.if(schValid, validateClause("then"));
      } else {
        gen.if((0, codegen_1.not)(schValid), validateClause("else"));
      }
      cxt.pass(valid, () => cxt.error(true));
      function validateIf() {
        const schCxt = cxt.subschema({
          keyword: "if",
          compositeRule: true,
          createErrors: false,
          allErrors: false
        }, schValid);
        cxt.mergeEvaluated(schCxt);
      }
      function validateClause(keyword, ifClause) {
        return () => {
          const schCxt = cxt.subschema({ keyword }, schValid);
          gen.assign(valid, schValid);
          cxt.mergeValidEvaluated(schCxt, valid);
          if (ifClause)
            gen.assign(ifClause, (0, codegen_1._)`${keyword}`);
          else
            cxt.setParams({ ifClause: keyword });
        };
      }
    }
  };
  function hasSchema(it, keyword) {
    const schema = it.schema[keyword];
    return schema !== undefined && !(0, util_1.alwaysValidSchema)(it, schema);
  }
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/thenElse.js
var require_thenElse = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var util_1 = require_util();
  var def = {
    keyword: ["then", "else"],
    schemaType: ["object", "boolean"],
    code({ keyword, parentSchema, it }) {
      if (parentSchema.if === undefined)
        (0, util_1.checkStrictMode)(it, `"${keyword}" without "if" is ignored`);
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/applicator/index.js
var require_applicator = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var additionalItems_1 = require_additionalItems();
  var prefixItems_1 = require_prefixItems();
  var items_1 = require_items();
  var items2020_1 = require_items2020();
  var contains_1 = require_contains();
  var dependencies_1 = require_dependencies();
  var propertyNames_1 = require_propertyNames();
  var additionalProperties_1 = require_additionalProperties();
  var properties_1 = require_properties();
  var patternProperties_1 = require_patternProperties();
  var not_1 = require_not();
  var anyOf_1 = require_anyOf();
  var oneOf_1 = require_oneOf();
  var allOf_1 = require_allOf();
  var if_1 = require_if();
  var thenElse_1 = require_thenElse();
  function getApplicator(draft2020 = false) {
    const applicator = [
      not_1.default,
      anyOf_1.default,
      oneOf_1.default,
      allOf_1.default,
      if_1.default,
      thenElse_1.default,
      propertyNames_1.default,
      additionalProperties_1.default,
      dependencies_1.default,
      properties_1.default,
      patternProperties_1.default
    ];
    if (draft2020)
      applicator.push(prefixItems_1.default, items2020_1.default);
    else
      applicator.push(additionalItems_1.default, items_1.default);
    applicator.push(contains_1.default);
    return applicator;
  }
  exports.default = getApplicator;
});

// node_modules/ajv/dist/vocabularies/format/format.js
var require_format = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var error = {
    message: ({ schemaCode }) => (0, codegen_1.str)`must match format "${schemaCode}"`,
    params: ({ schemaCode }) => (0, codegen_1._)`{format: ${schemaCode}}`
  };
  var def = {
    keyword: "format",
    type: ["number", "string"],
    schemaType: "string",
    $data: true,
    error,
    code(cxt, ruleType) {
      const { gen, data, $data, schema, schemaCode, it } = cxt;
      const { opts, errSchemaPath, schemaEnv, self } = it;
      if (!opts.validateFormats)
        return;
      if ($data)
        validate$DataFormat();
      else
        validateFormat();
      function validate$DataFormat() {
        const fmts = gen.scopeValue("formats", {
          ref: self.formats,
          code: opts.code.formats
        });
        const fDef = gen.const("fDef", (0, codegen_1._)`${fmts}[${schemaCode}]`);
        const fType = gen.let("fType");
        const format = gen.let("format");
        gen.if((0, codegen_1._)`typeof ${fDef} == "object" && !(${fDef} instanceof RegExp)`, () => gen.assign(fType, (0, codegen_1._)`${fDef}.type || "string"`).assign(format, (0, codegen_1._)`${fDef}.validate`), () => gen.assign(fType, (0, codegen_1._)`"string"`).assign(format, fDef));
        cxt.fail$data((0, codegen_1.or)(unknownFmt(), invalidFmt()));
        function unknownFmt() {
          if (opts.strictSchema === false)
            return codegen_1.nil;
          return (0, codegen_1._)`${schemaCode} && !${format}`;
        }
        function invalidFmt() {
          const callFormat = schemaEnv.$async ? (0, codegen_1._)`(${fDef}.async ? await ${format}(${data}) : ${format}(${data}))` : (0, codegen_1._)`${format}(${data})`;
          const validData = (0, codegen_1._)`(typeof ${format} == "function" ? ${callFormat} : ${format}.test(${data}))`;
          return (0, codegen_1._)`${format} && ${format} !== true && ${fType} === ${ruleType} && !${validData}`;
        }
      }
      function validateFormat() {
        const formatDef = self.formats[schema];
        if (!formatDef) {
          unknownFormat();
          return;
        }
        if (formatDef === true)
          return;
        const [fmtType, format, fmtRef] = getFormat(formatDef);
        if (fmtType === ruleType)
          cxt.pass(validCondition());
        function unknownFormat() {
          if (opts.strictSchema === false) {
            self.logger.warn(unknownMsg());
            return;
          }
          throw new Error(unknownMsg());
          function unknownMsg() {
            return `unknown format "${schema}" ignored in schema at path "${errSchemaPath}"`;
          }
        }
        function getFormat(fmtDef) {
          const code = fmtDef instanceof RegExp ? (0, codegen_1.regexpCode)(fmtDef) : opts.code.formats ? (0, codegen_1._)`${opts.code.formats}${(0, codegen_1.getProperty)(schema)}` : undefined;
          const fmt = gen.scopeValue("formats", { key: schema, ref: fmtDef, code });
          if (typeof fmtDef == "object" && !(fmtDef instanceof RegExp)) {
            return [fmtDef.type || "string", fmtDef.validate, (0, codegen_1._)`${fmt}.validate`];
          }
          return ["string", fmtDef, fmt];
        }
        function validCondition() {
          if (typeof formatDef == "object" && !(formatDef instanceof RegExp) && formatDef.async) {
            if (!schemaEnv.$async)
              throw new Error("async format in sync schema");
            return (0, codegen_1._)`await ${fmtRef}(${data})`;
          }
          return typeof format == "function" ? (0, codegen_1._)`${fmtRef}(${data})` : (0, codegen_1._)`${fmtRef}.test(${data})`;
        }
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/vocabularies/format/index.js
var require_format2 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var format_1 = require_format();
  var format = [format_1.default];
  exports.default = format;
});

// node_modules/ajv/dist/vocabularies/metadata.js
var require_metadata = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.contentVocabulary = exports.metadataVocabulary = undefined;
  exports.metadataVocabulary = [
    "title",
    "description",
    "default",
    "deprecated",
    "readOnly",
    "writeOnly",
    "examples"
  ];
  exports.contentVocabulary = [
    "contentMediaType",
    "contentEncoding",
    "contentSchema"
  ];
});

// node_modules/ajv/dist/vocabularies/draft7.js
var require_draft7 = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var core_1 = require_core2();
  var validation_1 = require_validation();
  var applicator_1 = require_applicator();
  var format_1 = require_format2();
  var metadata_1 = require_metadata();
  var draft7Vocabularies = [
    core_1.default,
    validation_1.default,
    (0, applicator_1.default)(),
    format_1.default,
    metadata_1.metadataVocabulary,
    metadata_1.contentVocabulary
  ];
  exports.default = draft7Vocabularies;
});

// node_modules/ajv/dist/vocabularies/discriminator/types.js
var require_types = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.DiscrError = undefined;
  var DiscrError;
  (function(DiscrError) {
    DiscrError["Tag"] = "tag";
    DiscrError["Mapping"] = "mapping";
  })(DiscrError || (exports.DiscrError = DiscrError = {}));
});

// node_modules/ajv/dist/vocabularies/discriminator/index.js
var require_discriminator = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var codegen_1 = require_codegen();
  var types_1 = require_types();
  var compile_1 = require_compile();
  var ref_error_1 = require_ref_error();
  var util_1 = require_util();
  var error = {
    message: ({ params: { discrError, tagName } }) => discrError === types_1.DiscrError.Tag ? `tag "${tagName}" must be string` : `value of tag "${tagName}" must be in oneOf`,
    params: ({ params: { discrError, tag, tagName } }) => (0, codegen_1._)`{error: ${discrError}, tag: ${tagName}, tagValue: ${tag}}`
  };
  var def = {
    keyword: "discriminator",
    type: "object",
    schemaType: "object",
    error,
    code(cxt) {
      const { gen, data, schema, parentSchema, it } = cxt;
      const { oneOf } = parentSchema;
      if (!it.opts.discriminator) {
        throw new Error("discriminator: requires discriminator option");
      }
      const tagName = schema.propertyName;
      if (typeof tagName != "string")
        throw new Error("discriminator: requires propertyName");
      if (schema.mapping)
        throw new Error("discriminator: mapping is not supported");
      if (!oneOf)
        throw new Error("discriminator: requires oneOf keyword");
      const valid = gen.let("valid", false);
      const tag = gen.const("tag", (0, codegen_1._)`${data}${(0, codegen_1.getProperty)(tagName)}`);
      gen.if((0, codegen_1._)`typeof ${tag} == "string"`, () => validateMapping(), () => cxt.error(false, { discrError: types_1.DiscrError.Tag, tag, tagName }));
      cxt.ok(valid);
      function validateMapping() {
        const mapping = getMapping();
        gen.if(false);
        for (const tagValue in mapping) {
          gen.elseIf((0, codegen_1._)`${tag} === ${tagValue}`);
          gen.assign(valid, applyTagSchema(mapping[tagValue]));
        }
        gen.else();
        cxt.error(false, { discrError: types_1.DiscrError.Mapping, tag, tagName });
        gen.endIf();
      }
      function applyTagSchema(schemaProp) {
        const _valid = gen.name("valid");
        const schCxt = cxt.subschema({ keyword: "oneOf", schemaProp }, _valid);
        cxt.mergeEvaluated(schCxt, codegen_1.Name);
        return _valid;
      }
      function getMapping() {
        var _a;
        const oneOfMapping = {};
        const topRequired = hasRequired(parentSchema);
        let tagRequired = true;
        for (let i = 0;i < oneOf.length; i++) {
          let sch = oneOf[i];
          if ((sch === null || sch === undefined ? undefined : sch.$ref) && !(0, util_1.schemaHasRulesButRef)(sch, it.self.RULES)) {
            const ref = sch.$ref;
            sch = compile_1.resolveRef.call(it.self, it.schemaEnv.root, it.baseId, ref);
            if (sch instanceof compile_1.SchemaEnv)
              sch = sch.schema;
            if (sch === undefined)
              throw new ref_error_1.default(it.opts.uriResolver, it.baseId, ref);
          }
          const propSch = (_a = sch === null || sch === undefined ? undefined : sch.properties) === null || _a === undefined ? undefined : _a[tagName];
          if (typeof propSch != "object") {
            throw new Error(`discriminator: oneOf subschemas (or referenced schemas) must have "properties/${tagName}"`);
          }
          tagRequired = tagRequired && (topRequired || hasRequired(sch));
          addMappings(propSch, i);
        }
        if (!tagRequired)
          throw new Error(`discriminator: "${tagName}" must be required`);
        return oneOfMapping;
        function hasRequired({ required }) {
          return Array.isArray(required) && required.includes(tagName);
        }
        function addMappings(sch, i) {
          if (sch.const) {
            addMapping(sch.const, i);
          } else if (sch.enum) {
            for (const tagValue of sch.enum) {
              addMapping(tagValue, i);
            }
          } else {
            throw new Error(`discriminator: "properties/${tagName}" must have "const" or "enum"`);
          }
        }
        function addMapping(tagValue, i) {
          if (typeof tagValue != "string" || tagValue in oneOfMapping) {
            throw new Error(`discriminator: "${tagName}" values must be unique strings`);
          }
          oneOfMapping[tagValue] = i;
        }
      }
    }
  };
  exports.default = def;
});

// node_modules/ajv/dist/refs/json-schema-draft-07.json
var require_json_schema_draft_07 = __commonJS(function(exports, module) {
  module.exports = {
    $schema: "http://json-schema.org/draft-07/schema#",
    $id: "http://json-schema.org/draft-07/schema#",
    title: "Core schema meta-schema",
    definitions: {
      schemaArray: {
        type: "array",
        minItems: 1,
        items: { $ref: "#" }
      },
      nonNegativeInteger: {
        type: "integer",
        minimum: 0
      },
      nonNegativeIntegerDefault0: {
        allOf: [{ $ref: "#/definitions/nonNegativeInteger" }, { default: 0 }]
      },
      simpleTypes: {
        enum: ["array", "boolean", "integer", "null", "number", "object", "string"]
      },
      stringArray: {
        type: "array",
        items: { type: "string" },
        uniqueItems: true,
        default: []
      }
    },
    type: ["object", "boolean"],
    properties: {
      $id: {
        type: "string",
        format: "uri-reference"
      },
      $schema: {
        type: "string",
        format: "uri"
      },
      $ref: {
        type: "string",
        format: "uri-reference"
      },
      $comment: {
        type: "string"
      },
      title: {
        type: "string"
      },
      description: {
        type: "string"
      },
      default: true,
      readOnly: {
        type: "boolean",
        default: false
      },
      examples: {
        type: "array",
        items: true
      },
      multipleOf: {
        type: "number",
        exclusiveMinimum: 0
      },
      maximum: {
        type: "number"
      },
      exclusiveMaximum: {
        type: "number"
      },
      minimum: {
        type: "number"
      },
      exclusiveMinimum: {
        type: "number"
      },
      maxLength: { $ref: "#/definitions/nonNegativeInteger" },
      minLength: { $ref: "#/definitions/nonNegativeIntegerDefault0" },
      pattern: {
        type: "string",
        format: "regex"
      },
      additionalItems: { $ref: "#" },
      items: {
        anyOf: [{ $ref: "#" }, { $ref: "#/definitions/schemaArray" }],
        default: true
      },
      maxItems: { $ref: "#/definitions/nonNegativeInteger" },
      minItems: { $ref: "#/definitions/nonNegativeIntegerDefault0" },
      uniqueItems: {
        type: "boolean",
        default: false
      },
      contains: { $ref: "#" },
      maxProperties: { $ref: "#/definitions/nonNegativeInteger" },
      minProperties: { $ref: "#/definitions/nonNegativeIntegerDefault0" },
      required: { $ref: "#/definitions/stringArray" },
      additionalProperties: { $ref: "#" },
      definitions: {
        type: "object",
        additionalProperties: { $ref: "#" },
        default: {}
      },
      properties: {
        type: "object",
        additionalProperties: { $ref: "#" },
        default: {}
      },
      patternProperties: {
        type: "object",
        additionalProperties: { $ref: "#" },
        propertyNames: { format: "regex" },
        default: {}
      },
      dependencies: {
        type: "object",
        additionalProperties: {
          anyOf: [{ $ref: "#" }, { $ref: "#/definitions/stringArray" }]
        }
      },
      propertyNames: { $ref: "#" },
      const: true,
      enum: {
        type: "array",
        items: true,
        minItems: 1,
        uniqueItems: true
      },
      type: {
        anyOf: [
          { $ref: "#/definitions/simpleTypes" },
          {
            type: "array",
            items: { $ref: "#/definitions/simpleTypes" },
            minItems: 1,
            uniqueItems: true
          }
        ]
      },
      format: { type: "string" },
      contentMediaType: { type: "string" },
      contentEncoding: { type: "string" },
      if: { $ref: "#" },
      then: { $ref: "#" },
      else: { $ref: "#" },
      allOf: { $ref: "#/definitions/schemaArray" },
      anyOf: { $ref: "#/definitions/schemaArray" },
      oneOf: { $ref: "#/definitions/schemaArray" },
      not: { $ref: "#" }
    },
    default: true
  };
});

// node_modules/ajv/dist/ajv.js
var require_ajv = __commonJS(function(exports, module) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.MissingRefError = exports.ValidationError = exports.CodeGen = exports.Name = exports.nil = exports.stringify = exports.str = exports._ = exports.KeywordCxt = exports.Ajv = undefined;
  var core_1 = require_core();
  var draft7_1 = require_draft7();
  var discriminator_1 = require_discriminator();
  var draft7MetaSchema = require_json_schema_draft_07();
  var META_SUPPORT_DATA = ["/properties"];
  var META_SCHEMA_ID = "http://json-schema.org/draft-07/schema";

  class Ajv extends core_1.default {
    _addVocabularies() {
      super._addVocabularies();
      draft7_1.default.forEach((v) => this.addVocabulary(v));
      if (this.opts.discriminator)
        this.addKeyword(discriminator_1.default);
    }
    _addDefaultMetaSchema() {
      super._addDefaultMetaSchema();
      if (!this.opts.meta)
        return;
      const metaSchema = this.opts.$data ? this.$dataMetaSchema(draft7MetaSchema, META_SUPPORT_DATA) : draft7MetaSchema;
      this.addMetaSchema(metaSchema, META_SCHEMA_ID, false);
      this.refs["http://json-schema.org/schema"] = META_SCHEMA_ID;
    }
    defaultMeta() {
      return this.opts.defaultMeta = super.defaultMeta() || (this.getSchema(META_SCHEMA_ID) ? META_SCHEMA_ID : undefined);
    }
  }
  exports.Ajv = Ajv;
  module.exports = exports = Ajv;
  module.exports.Ajv = Ajv;
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.default = Ajv;
  var validate_1 = require_validate();
  Object.defineProperty(exports, "KeywordCxt", { enumerable: true, get: function() {
    return validate_1.KeywordCxt;
  } });
  var codegen_1 = require_codegen();
  Object.defineProperty(exports, "_", { enumerable: true, get: function() {
    return codegen_1._;
  } });
  Object.defineProperty(exports, "str", { enumerable: true, get: function() {
    return codegen_1.str;
  } });
  Object.defineProperty(exports, "stringify", { enumerable: true, get: function() {
    return codegen_1.stringify;
  } });
  Object.defineProperty(exports, "nil", { enumerable: true, get: function() {
    return codegen_1.nil;
  } });
  Object.defineProperty(exports, "Name", { enumerable: true, get: function() {
    return codegen_1.Name;
  } });
  Object.defineProperty(exports, "CodeGen", { enumerable: true, get: function() {
    return codegen_1.CodeGen;
  } });
  var validation_error_1 = require_validation_error();
  Object.defineProperty(exports, "ValidationError", { enumerable: true, get: function() {
    return validation_error_1.default;
  } });
  var ref_error_1 = require_ref_error();
  Object.defineProperty(exports, "MissingRefError", { enumerable: true, get: function() {
    return ref_error_1.default;
  } });
});

// node_modules/ajv-formats/dist/formats.js
var require_formats = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.formatNames = exports.fastFormats = exports.fullFormats = undefined;
  function fmtDef(validate, compare) {
    return { validate, compare };
  }
  exports.fullFormats = {
    date: fmtDef(date, compareDate),
    time: fmtDef(getTime(true), compareTime),
    "date-time": fmtDef(getDateTime(true), compareDateTime),
    "iso-time": fmtDef(getTime(), compareIsoTime),
    "iso-date-time": fmtDef(getDateTime(), compareIsoDateTime),
    duration: /^P(?!$)((\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+S)?)?|(\d+W)?)$/,
    uri,
    "uri-reference": /^(?:[a-z][a-z0-9+\-.]*:)?(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'"()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'"()*+,;=:@]|%[0-9a-f]{2})*)*)?(?:\?(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'"()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i,
    "uri-template": /^(?:(?:[^\x00-\x20"'<>%\\^`{|}]|%[0-9a-f]{2})|\{[+#./;?&=,!@|]?(?:[a-z0-9_]|%[0-9a-f]{2})+(?::[1-9][0-9]{0,3}|\*)?(?:,(?:[a-z0-9_]|%[0-9a-f]{2})+(?::[1-9][0-9]{0,3}|\*)?)*\})*$/i,
    url: /^(?:https?|ftp):\/\/(?:\S+(?::\S*)?@)?(?:(?!(?:10|127)(?:\.\d{1,3}){3})(?!(?:169\.254|192\.168)(?:\.\d{1,3}){2})(?!172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})(?:[1-9]\d?|1\d\d|2[01]\d|22[0-3])(?:\.(?:1?\d{1,2}|2[0-4]\d|25[0-5])){2}(?:\.(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-4]))|(?:(?:[a-z0-9\u{00a1}-\u{ffff}]+-)*[a-z0-9\u{00a1}-\u{ffff}]+)(?:\.(?:[a-z0-9\u{00a1}-\u{ffff}]+-)*[a-z0-9\u{00a1}-\u{ffff}]+)*(?:\.(?:[a-z\u{00a1}-\u{ffff}]{2,})))(?::\d{2,5})?(?:\/[^\s]*)?$/iu,
    email: /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i,
    hostname: /^(?=.{1,253}\.?$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[-0-9a-z]{0,61}[0-9a-z])?)*\.?$/i,
    ipv4: /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/,
    ipv6: /^((([0-9a-f]{1,4}:){7}([0-9a-f]{1,4}|:))|(([0-9a-f]{1,4}:){6}(:[0-9a-f]{1,4}|((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){5}(((:[0-9a-f]{1,4}){1,2})|:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3})|:))|(([0-9a-f]{1,4}:){4}(((:[0-9a-f]{1,4}){1,3})|((:[0-9a-f]{1,4})?:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){3}(((:[0-9a-f]{1,4}){1,4})|((:[0-9a-f]{1,4}){0,2}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){2}(((:[0-9a-f]{1,4}){1,5})|((:[0-9a-f]{1,4}){0,3}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(([0-9a-f]{1,4}:){1}(((:[0-9a-f]{1,4}){1,6})|((:[0-9a-f]{1,4}){0,4}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:))|(:(((:[0-9a-f]{1,4}){1,7})|((:[0-9a-f]{1,4}){0,5}:((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}))|:)))$/i,
    regex,
    uuid: /^(?:urn:uuid:)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i,
    "json-pointer": /^(?:\/(?:[^~/]|~0|~1)*)*$/,
    "json-pointer-uri-fragment": /^#(?:\/(?:[a-z0-9_\-.!$&'()*+,;:=@]|%[0-9a-f]{2}|~0|~1)*)*$/i,
    "relative-json-pointer": /^(?:0|[1-9][0-9]*)(?:#|(?:\/(?:[^~/]|~0|~1)*)*)$/,
    byte,
    int32: { type: "number", validate: validateInt32 },
    int64: { type: "number", validate: validateInt64 },
    float: { type: "number", validate: validateNumber },
    double: { type: "number", validate: validateNumber },
    password: true,
    binary: true
  };
  exports.fastFormats = {
    ...exports.fullFormats,
    date: fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\d$/, compareDate),
    time: fmtDef(/^(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)$/i, compareTime),
    "date-time": fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\dt(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)$/i, compareDateTime),
    "iso-time": fmtDef(/^(?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)?$/i, compareIsoTime),
    "iso-date-time": fmtDef(/^\d\d\d\d-[0-1]\d-[0-3]\d[t\s](?:[0-2]\d:[0-5]\d:[0-5]\d|23:59:60)(?:\.\d+)?(?:z|[+-]\d\d(?::?\d\d)?)?$/i, compareIsoDateTime),
    uri: /^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/)?[^\s]*$/i,
    "uri-reference": /^(?:(?:[a-z][a-z0-9+\-.]*:)?\/?\/)?(?:[^\\\s#][^\s#]*)?(?:#[^\\\s]*)?$/i,
    email: /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i
  };
  exports.formatNames = Object.keys(exports.fullFormats);
  function isLeapYear(year) {
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  }
  var DATE = /^(\d\d\d\d)-(\d\d)-(\d\d)$/;
  var DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  function date(str) {
    const matches = DATE.exec(str);
    if (!matches)
      return false;
    const year = +matches[1];
    const month = +matches[2];
    const day = +matches[3];
    return month >= 1 && month <= 12 && day >= 1 && day <= (month === 2 && isLeapYear(year) ? 29 : DAYS[month]);
  }
  function compareDate(d1, d2) {
    if (!(d1 && d2))
      return;
    if (d1 > d2)
      return 1;
    if (d1 < d2)
      return -1;
    return 0;
  }
  var TIME = /^(\d\d):(\d\d):(\d\d(?:\.\d+)?)(z|([+-])(\d\d)(?::?(\d\d))?)?$/i;
  function getTime(strictTimeZone) {
    return function time(str) {
      const matches = TIME.exec(str);
      if (!matches)
        return false;
      const hr = +matches[1];
      const min = +matches[2];
      const sec = +matches[3];
      const tz = matches[4];
      const tzSign = matches[5] === "-" ? -1 : 1;
      const tzH = +(matches[6] || 0);
      const tzM = +(matches[7] || 0);
      if (tzH > 23 || tzM > 59 || strictTimeZone && !tz)
        return false;
      if (hr <= 23 && min <= 59 && sec < 60)
        return true;
      const utcMin = min - tzM * tzSign;
      const utcHr = hr - tzH * tzSign - (utcMin < 0 ? 1 : 0);
      return (utcHr === 23 || utcHr === -1) && (utcMin === 59 || utcMin === -1) && sec < 61;
    };
  }
  function compareTime(s1, s2) {
    if (!(s1 && s2))
      return;
    const t1 = new Date("2020-01-01T" + s1).valueOf();
    const t2 = new Date("2020-01-01T" + s2).valueOf();
    if (!(t1 && t2))
      return;
    return t1 - t2;
  }
  function compareIsoTime(t1, t2) {
    if (!(t1 && t2))
      return;
    const a1 = TIME.exec(t1);
    const a2 = TIME.exec(t2);
    if (!(a1 && a2))
      return;
    t1 = a1[1] + a1[2] + a1[3];
    t2 = a2[1] + a2[2] + a2[3];
    if (t1 > t2)
      return 1;
    if (t1 < t2)
      return -1;
    return 0;
  }
  var DATE_TIME_SEPARATOR = /t|\s/i;
  function getDateTime(strictTimeZone) {
    const time = getTime(strictTimeZone);
    return function date_time(str) {
      const dateTime = str.split(DATE_TIME_SEPARATOR);
      return dateTime.length === 2 && date(dateTime[0]) && time(dateTime[1]);
    };
  }
  function compareDateTime(dt1, dt2) {
    if (!(dt1 && dt2))
      return;
    const d1 = new Date(dt1).valueOf();
    const d2 = new Date(dt2).valueOf();
    if (!(d1 && d2))
      return;
    return d1 - d2;
  }
  function compareIsoDateTime(dt1, dt2) {
    if (!(dt1 && dt2))
      return;
    const [d1, t1] = dt1.split(DATE_TIME_SEPARATOR);
    const [d2, t2] = dt2.split(DATE_TIME_SEPARATOR);
    const res = compareDate(d1, d2);
    if (res === undefined)
      return;
    return res || compareTime(t1, t2);
  }
  var NOT_URI_FRAGMENT = /\/|:/;
  var URI = /^(?:[a-z][a-z0-9+\-.]*:)(?:\/?\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:]|%[0-9a-f]{2})*@)?(?:\[(?:(?:(?:(?:[0-9a-f]{1,4}:){6}|::(?:[0-9a-f]{1,4}:){5}|(?:[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){4}|(?:(?:[0-9a-f]{1,4}:){0,1}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){3}|(?:(?:[0-9a-f]{1,4}:){0,2}[0-9a-f]{1,4})?::(?:[0-9a-f]{1,4}:){2}|(?:(?:[0-9a-f]{1,4}:){0,3}[0-9a-f]{1,4})?::[0-9a-f]{1,4}:|(?:(?:[0-9a-f]{1,4}:){0,4}[0-9a-f]{1,4})?::)(?:[0-9a-f]{1,4}:[0-9a-f]{1,4}|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?))|(?:(?:[0-9a-f]{1,4}:){0,5}[0-9a-f]{1,4})?::[0-9a-f]{1,4}|(?:(?:[0-9a-f]{1,4}:){0,6}[0-9a-f]{1,4})?::)|[Vv][0-9a-f]+\.[a-z0-9\-._~!$&'()*+,;=:]+)\]|(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)|(?:[a-z0-9\-._~!$&'()*+,;=]|%[0-9a-f]{2})*)(?::\d*)?(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*|\/(?:(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)?|(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})+(?:\/(?:[a-z0-9\-._~!$&'()*+,;=:@]|%[0-9a-f]{2})*)*)(?:\?(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?(?:#(?:[a-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9a-f]{2})*)?$/i;
  function uri(str) {
    return NOT_URI_FRAGMENT.test(str) && URI.test(str);
  }
  var BYTE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/gm;
  function byte(str) {
    BYTE.lastIndex = 0;
    return BYTE.test(str);
  }
  var MIN_INT32 = -(2 ** 31);
  var MAX_INT32 = 2 ** 31 - 1;
  function validateInt32(value) {
    return Number.isInteger(value) && value <= MAX_INT32 && value >= MIN_INT32;
  }
  function validateInt64(value) {
    return Number.isInteger(value);
  }
  function validateNumber() {
    return true;
  }
  var Z_ANCHOR = /[^\\]\\Z/;
  function regex(str) {
    if (Z_ANCHOR.test(str))
      return false;
    try {
      new RegExp(str);
      return true;
    } catch (e) {
      return false;
    }
  }
});

// node_modules/ajv-formats/dist/limit.js
var require_limit = __commonJS(function(exports) {
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.formatLimitDefinition = undefined;
  var ajv_1 = require_ajv();
  var codegen_1 = require_codegen();
  var ops = codegen_1.operators;
  var KWDs = {
    formatMaximum: { okStr: "<=", ok: ops.LTE, fail: ops.GT },
    formatMinimum: { okStr: ">=", ok: ops.GTE, fail: ops.LT },
    formatExclusiveMaximum: { okStr: "<", ok: ops.LT, fail: ops.GTE },
    formatExclusiveMinimum: { okStr: ">", ok: ops.GT, fail: ops.LTE }
  };
  var error = {
    message: ({ keyword, schemaCode }) => (0, codegen_1.str)`should be ${KWDs[keyword].okStr} ${schemaCode}`,
    params: ({ keyword, schemaCode }) => (0, codegen_1._)`{comparison: ${KWDs[keyword].okStr}, limit: ${schemaCode}}`
  };
  exports.formatLimitDefinition = {
    keyword: Object.keys(KWDs),
    type: "string",
    schemaType: "string",
    $data: true,
    error,
    code(cxt) {
      const { gen, data, schemaCode, keyword, it } = cxt;
      const { opts, self } = it;
      if (!opts.validateFormats)
        return;
      const fCxt = new ajv_1.KeywordCxt(it, self.RULES.all.format.definition, "format");
      if (fCxt.$data)
        validate$DataFormat();
      else
        validateFormat();
      function validate$DataFormat() {
        const fmts = gen.scopeValue("formats", {
          ref: self.formats,
          code: opts.code.formats
        });
        const fmt = gen.const("fmt", (0, codegen_1._)`${fmts}[${fCxt.schemaCode}]`);
        cxt.fail$data((0, codegen_1.or)((0, codegen_1._)`typeof ${fmt} != "object"`, (0, codegen_1._)`${fmt} instanceof RegExp`, (0, codegen_1._)`typeof ${fmt}.compare != "function"`, compareCode(fmt)));
      }
      function validateFormat() {
        const format = fCxt.schema;
        const fmtDef = self.formats[format];
        if (!fmtDef || fmtDef === true)
          return;
        if (typeof fmtDef != "object" || fmtDef instanceof RegExp || typeof fmtDef.compare != "function") {
          throw new Error(`"${keyword}": format "${format}" does not define "compare" function`);
        }
        const fmt = gen.scopeValue("formats", {
          key: format,
          ref: fmtDef,
          code: opts.code.formats ? (0, codegen_1._)`${opts.code.formats}${(0, codegen_1.getProperty)(format)}` : undefined
        });
        cxt.fail$data(compareCode(fmt));
      }
      function compareCode(fmt) {
        return (0, codegen_1._)`${fmt}.compare(${data}, ${schemaCode}) ${KWDs[keyword].fail} 0`;
      }
    },
    dependencies: ["format"]
  };
  var formatLimitPlugin = (ajv) => {
    ajv.addKeyword(exports.formatLimitDefinition);
    return ajv;
  };
  exports.default = formatLimitPlugin;
});

// node_modules/ajv-formats/dist/index.js
var require_dist = __commonJS(function(exports, module) {
  Object.defineProperty(exports, "__esModule", { value: true });
  var formats_1 = require_formats();
  var limit_1 = require_limit();
  var codegen_1 = require_codegen();
  var fullName = new codegen_1.Name("fullFormats");
  var fastName = new codegen_1.Name("fastFormats");
  var formatsPlugin = (ajv, opts = { keywords: true }) => {
    if (Array.isArray(opts)) {
      addFormats(ajv, opts, formats_1.fullFormats, fullName);
      return ajv;
    }
    const [formats, exportName] = opts.mode === "fast" ? [formats_1.fastFormats, fastName] : [formats_1.fullFormats, fullName];
    const list = opts.formats || formats_1.formatNames;
    addFormats(ajv, list, formats, exportName);
    if (opts.keywords)
      (0, limit_1.default)(ajv);
    return ajv;
  };
  formatsPlugin.get = (name, mode = "full") => {
    const formats = mode === "fast" ? formats_1.fastFormats : formats_1.fullFormats;
    const f = formats[name];
    if (!f)
      throw new Error(`Unknown format "${name}"`);
    return f;
  };
  function addFormats(ajv, list, fs, exportName) {
    var _a;
    var _b;
    (_a = (_b = ajv.opts.code).formats) !== null && _a !== undefined || (_b.formats = (0, codegen_1._)`require("ajv-formats/dist/formats").${exportName}`);
    for (const f of list)
      ajv.addFormat(f, fs[f]);
  }
  module.exports = exports = formatsPlugin;
  Object.defineProperty(exports, "__esModule", { value: true });
  exports.default = formatsPlugin;
});

// node_modules/zod/v4/core/core.js
var NEVER = Object.freeze({
  status: "aborted"
});
function $constructor(name, initializer, params) {
  function init(inst, def) {
    var _a;
    Object.defineProperty(inst, "_zod", {
      value: inst._zod ?? {},
      enumerable: false
    });
    (_a = inst._zod).traits ?? (_a.traits = new Set);
    inst._zod.traits.add(name);
    initializer(inst, def);
    for (const k in _.prototype) {
      if (!(k in inst))
        Object.defineProperty(inst, k, { value: _.prototype[k].bind(inst) });
    }
    inst._zod.constr = _;
    inst._zod.def = def;
  }
  const Parent = params?.Parent ?? Object;

  class Definition extends Parent {
  }
  Object.defineProperty(Definition, "name", { value: name });
  function _(def) {
    var _a;
    const inst = params?.Parent ? new Definition : this;
    init(inst, def);
    (_a = inst._zod).deferred ?? (_a.deferred = []);
    for (const fn of inst._zod.deferred) {
      fn();
    }
    return inst;
  }
  Object.defineProperty(_, "init", { value: init });
  Object.defineProperty(_, Symbol.hasInstance, {
    value: (inst) => {
      if (params?.Parent && inst instanceof params.Parent)
        return true;
      return inst?._zod?.traits?.has(name);
    }
  });
  Object.defineProperty(_, "name", { value: name });
  return _;
}
var $brand = Symbol("zod_brand");

class $ZodAsyncError extends Error {
  constructor() {
    super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
  }
}
var globalConfig = {};
function config(newConfig) {
  if (newConfig)
    Object.assign(globalConfig, newConfig);
  return globalConfig;
}
// node_modules/zod/v4/core/util.js
function getEnumValues(entries) {
  const numericValues = Object.values(entries).filter((v) => typeof v === "number");
  const values = Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
  return values;
}
function joinValues(array, separator = "|") {
  return array.map((val) => stringifyPrimitive(val)).join(separator);
}
function jsonStringifyReplacer(_, value) {
  if (typeof value === "bigint")
    return value.toString();
  return value;
}
function cached(getter) {
  const set = false;
  return {
    get value() {
      if (!set) {
        const value = getter();
        Object.defineProperty(this, "value", { value });
        return value;
      }
      throw new Error("cached value already set");
    }
  };
}
function nullish(input) {
  return input === null || input === undefined;
}
function cleanRegex(source) {
  const start = source.startsWith("^") ? 1 : 0;
  const end = source.endsWith("$") ? source.length - 1 : source.length;
  return source.slice(start, end);
}
function floatSafeRemainder(val, step) {
  const valDecCount = (val.toString().split(".")[1] || "").length;
  const stepDecCount = (step.toString().split(".")[1] || "").length;
  const decCount = valDecCount > stepDecCount ? valDecCount : stepDecCount;
  const valInt = Number.parseInt(val.toFixed(decCount).replace(".", ""));
  const stepInt = Number.parseInt(step.toFixed(decCount).replace(".", ""));
  return valInt % stepInt / 10 ** decCount;
}
function defineLazy(object, key, getter) {
  const set = false;
  Object.defineProperty(object, key, {
    get() {
      if (!set) {
        const value = getter();
        object[key] = value;
        return value;
      }
      throw new Error("cached value already set");
    },
    set(v) {
      Object.defineProperty(object, key, {
        value: v
      });
    },
    configurable: true
  });
}
function assignProp(target, prop, value) {
  Object.defineProperty(target, prop, {
    value,
    writable: true,
    enumerable: true,
    configurable: true
  });
}
function esc(str) {
  return JSON.stringify(str);
}
var captureStackTrace = Error.captureStackTrace ? Error.captureStackTrace : (..._args) => {};
function isObject(data) {
  return typeof data === "object" && data !== null && !Array.isArray(data);
}
var allowsEval = cached(() => {
  if (typeof navigator !== "undefined" && navigator?.userAgent?.includes("Cloudflare")) {
    return false;
  }
  try {
    const F = Function;
    new F("");
    return true;
  } catch (_) {
    return false;
  }
});
function isPlainObject(o) {
  if (isObject(o) === false)
    return false;
  const ctor = o.constructor;
  if (ctor === undefined)
    return true;
  const prot = ctor.prototype;
  if (isObject(prot) === false)
    return false;
  if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === false) {
    return false;
  }
  return true;
}
var propertyKeyTypes = new Set(["string", "number", "symbol"]);
var primitiveTypes = new Set(["string", "number", "bigint", "boolean", "symbol", "undefined"]);
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function clone(inst, def, params) {
  const cl = new inst._zod.constr(def ?? inst._zod.def);
  if (!def || params?.parent)
    cl._zod.parent = inst;
  return cl;
}
function normalizeParams(_params) {
  const params = _params;
  if (!params)
    return {};
  if (typeof params === "string")
    return { error: () => params };
  if (params?.message !== undefined) {
    if (params?.error !== undefined)
      throw new Error("Cannot specify both `message` and `error` params");
    params.error = params.message;
  }
  delete params.message;
  if (typeof params.error === "string")
    return { ...params, error: () => params.error };
  return params;
}
function stringifyPrimitive(value) {
  if (typeof value === "bigint")
    return value.toString() + "n";
  if (typeof value === "string")
    return `"${value}"`;
  return `${value}`;
}
function optionalKeys(shape) {
  return Object.keys(shape).filter((k) => {
    return shape[k]._zod.optin === "optional" && shape[k]._zod.optout === "optional";
  });
}
var NUMBER_FORMAT_RANGES = {
  safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  int32: [-2147483648, 2147483647],
  uint32: [0, 4294967295],
  float32: [-340282346638528860000000000000000000000, 340282346638528860000000000000000000000],
  float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
};
function pick(schema, mask) {
  const newShape = {};
  const currDef = schema._zod.def;
  for (const key in mask) {
    if (!(key in currDef.shape)) {
      throw new Error(`Unrecognized key: "${key}"`);
    }
    if (!mask[key])
      continue;
    newShape[key] = currDef.shape[key];
  }
  return clone(schema, {
    ...schema._zod.def,
    shape: newShape,
    checks: []
  });
}
function omit(schema, mask) {
  const newShape = { ...schema._zod.def.shape };
  const currDef = schema._zod.def;
  for (const key in mask) {
    if (!(key in currDef.shape)) {
      throw new Error(`Unrecognized key: "${key}"`);
    }
    if (!mask[key])
      continue;
    delete newShape[key];
  }
  return clone(schema, {
    ...schema._zod.def,
    shape: newShape,
    checks: []
  });
}
function extend(schema, shape) {
  if (!isPlainObject(shape)) {
    throw new Error("Invalid input to extend: expected a plain object");
  }
  const def = {
    ...schema._zod.def,
    get shape() {
      const _shape = { ...schema._zod.def.shape, ...shape };
      assignProp(this, "shape", _shape);
      return _shape;
    },
    checks: []
  };
  return clone(schema, def);
}
function merge(a, b) {
  return clone(a, {
    ...a._zod.def,
    get shape() {
      const _shape = { ...a._zod.def.shape, ...b._zod.def.shape };
      assignProp(this, "shape", _shape);
      return _shape;
    },
    catchall: b._zod.def.catchall,
    checks: []
  });
}
function partial(Class, schema, mask) {
  const oldShape = schema._zod.def.shape;
  const shape = { ...oldShape };
  if (mask) {
    for (const key in mask) {
      if (!(key in oldShape)) {
        throw new Error(`Unrecognized key: "${key}"`);
      }
      if (!mask[key])
        continue;
      shape[key] = Class ? new Class({
        type: "optional",
        innerType: oldShape[key]
      }) : oldShape[key];
    }
  } else {
    for (const key in oldShape) {
      shape[key] = Class ? new Class({
        type: "optional",
        innerType: oldShape[key]
      }) : oldShape[key];
    }
  }
  return clone(schema, {
    ...schema._zod.def,
    shape,
    checks: []
  });
}
function required(Class, schema, mask) {
  const oldShape = schema._zod.def.shape;
  const shape = { ...oldShape };
  if (mask) {
    for (const key in mask) {
      if (!(key in shape)) {
        throw new Error(`Unrecognized key: "${key}"`);
      }
      if (!mask[key])
        continue;
      shape[key] = new Class({
        type: "nonoptional",
        innerType: oldShape[key]
      });
    }
  } else {
    for (const key in oldShape) {
      shape[key] = new Class({
        type: "nonoptional",
        innerType: oldShape[key]
      });
    }
  }
  return clone(schema, {
    ...schema._zod.def,
    shape,
    checks: []
  });
}
function aborted(x, startIndex = 0) {
  for (let i = startIndex;i < x.issues.length; i++) {
    if (x.issues[i]?.continue !== true)
      return true;
  }
  return false;
}
function prefixIssues(path, issues) {
  return issues.map((iss) => {
    var _a;
    (_a = iss).path ?? (_a.path = []);
    iss.path.unshift(path);
    return iss;
  });
}
function unwrapMessage(message) {
  return typeof message === "string" ? message : message?.message;
}
function finalizeIssue(iss, ctx, config) {
  const full = { ...iss, path: iss.path ?? [] };
  if (!iss.message) {
    const message = unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config.customError?.(iss)) ?? unwrapMessage(config.localeError?.(iss)) ?? "Invalid input";
    full.message = message;
  }
  delete full.inst;
  delete full.continue;
  if (!ctx?.reportInput) {
    delete full.input;
  }
  return full;
}
function getLengthableOrigin(input) {
  if (Array.isArray(input))
    return "array";
  if (typeof input === "string")
    return "string";
  return "unknown";
}
function issue(...args) {
  const [iss, input, inst] = args;
  if (typeof iss === "string") {
    return {
      message: iss,
      code: "custom",
      input,
      inst
    };
  }
  return { ...iss };
}

// node_modules/zod/v4/core/errors.js
var initializer = (inst, def) => {
  inst.name = "$ZodError";
  Object.defineProperty(inst, "_zod", {
    value: inst._zod,
    enumerable: false
  });
  Object.defineProperty(inst, "issues", {
    value: def,
    enumerable: false
  });
  Object.defineProperty(inst, "message", {
    get() {
      return JSON.stringify(def, jsonStringifyReplacer, 2);
    },
    enumerable: true
  });
  Object.defineProperty(inst, "toString", {
    value: () => inst.message,
    enumerable: false
  });
};
var $ZodError = $constructor("$ZodError", initializer);
var $ZodRealError = $constructor("$ZodError", initializer, { Parent: Error });
function flattenError(error, mapper = (issue) => issue.message) {
  const fieldErrors = {};
  const formErrors = [];
  for (const sub of error.issues) {
    if (sub.path.length > 0) {
      fieldErrors[sub.path[0]] = fieldErrors[sub.path[0]] || [];
      fieldErrors[sub.path[0]].push(mapper(sub));
    } else {
      formErrors.push(mapper(sub));
    }
  }
  return { formErrors, fieldErrors };
}
function formatError(error, _mapper) {
  const mapper = _mapper || function(issue) {
    return issue.message;
  };
  const fieldErrors = { _errors: [] };
  const processError = (error) => {
    for (const issue of error.issues) {
      if (issue.code === "invalid_union" && issue.errors.length) {
        issue.errors.map((issues) => processError({ issues }));
      } else if (issue.code === "invalid_key") {
        processError({ issues: issue.issues });
      } else if (issue.code === "invalid_element") {
        processError({ issues: issue.issues });
      } else if (issue.path.length === 0) {
        fieldErrors._errors.push(mapper(issue));
      } else {
        let curr = fieldErrors;
        let i = 0;
        while (i < issue.path.length) {
          const el = issue.path[i];
          const terminal = i === issue.path.length - 1;
          if (!terminal) {
            curr[el] = curr[el] || { _errors: [] };
          } else {
            curr[el] = curr[el] || { _errors: [] };
            curr[el]._errors.push(mapper(issue));
          }
          curr = curr[el];
          i++;
        }
      }
    }
  };
  processError(error);
  return fieldErrors;
}

// node_modules/zod/v4/core/parse.js
var _parse = (_Err) => (schema, value, _ctx, _params) => {
  const ctx = _ctx ? Object.assign(_ctx, { async: false }) : { async: false };
  const result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise) {
    throw new $ZodAsyncError;
  }
  if (result.issues.length) {
    const e = new (_params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
    captureStackTrace(e, _params?.callee);
    throw e;
  }
  return result.value;
};
var _parseAsync = (_Err) => async (schema, value, _ctx, params) => {
  const ctx = _ctx ? Object.assign(_ctx, { async: true }) : { async: true };
  let result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  if (result.issues.length) {
    const e = new (params?.Err ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
    captureStackTrace(e, params?.callee);
    throw e;
  }
  return result.value;
};
var _safeParse = (_Err) => (schema, value, _ctx) => {
  const ctx = _ctx ? { ..._ctx, async: false } : { async: false };
  const result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise) {
    throw new $ZodAsyncError;
  }
  return result.issues.length ? {
    success: false,
    error: new (_Err ?? $ZodError)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  } : { success: true, data: result.value };
};
var safeParse = /* @__PURE__ */ _safeParse($ZodRealError);
var _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
  const ctx = _ctx ? Object.assign(_ctx, { async: true }) : { async: true };
  let result = schema._zod.run({ value, issues: [] }, ctx);
  if (result instanceof Promise)
    result = await result;
  return result.issues.length ? {
    success: false,
    error: new _Err(result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  } : { success: true, data: result.value };
};
var safeParseAsync = /* @__PURE__ */ _safeParseAsync($ZodRealError);
// node_modules/zod/v4/core/regexes.js
var cuid = /^[cC][^\s-]{8,}$/;
var cuid2 = /^[0-9a-z]+$/;
var ulid = /^[0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{26}$/;
var xid = /^[0-9a-vA-V]{20}$/;
var ksuid = /^[A-Za-z0-9]{27}$/;
var nanoid = /^[a-zA-Z0-9_-]{21}$/;
var duration = /^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/;
var guid = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
var uuid = (version) => {
  if (!version)
    return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000)$/;
  return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
};
var email = /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-\.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
var _emoji = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
function emoji() {
  return new RegExp(_emoji, "u");
}
var ipv4 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
var ipv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|::|([0-9a-fA-F]{1,4})?::([0-9a-fA-F]{1,4}:?){0,6})$/;
var cidrv4 = /^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/;
var cidrv6 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|::|([0-9a-fA-F]{1,4})?::([0-9a-fA-F]{1,4}:?){0,6})\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
var base64 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/;
var base64url = /^[A-Za-z0-9_-]*$/;
var hostname = /^([a-zA-Z0-9-]+\.)*[a-zA-Z0-9-]+$/;
var e164 = /^\+(?:[0-9]){6,14}[0-9]$/;
var dateSource = `(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))`;
var date = /* @__PURE__ */ new RegExp(`^${dateSource}$`);
function timeSource(args) {
  const hhmm = `(?:[01]\\d|2[0-3]):[0-5]\\d`;
  const regex = typeof args.precision === "number" ? args.precision === -1 ? `${hhmm}` : args.precision === 0 ? `${hhmm}:[0-5]\\d` : `${hhmm}:[0-5]\\d\\.\\d{${args.precision}}` : `${hhmm}(?::[0-5]\\d(?:\\.\\d+)?)?`;
  return regex;
}
function time(args) {
  return new RegExp(`^${timeSource(args)}$`);
}
function datetime(args) {
  const time = timeSource({ precision: args.precision });
  const opts = ["Z"];
  if (args.local)
    opts.push("");
  if (args.offset)
    opts.push(`([+-]\\d{2}:\\d{2})`);
  const timeRegex = `${time}(?:${opts.join("|")})`;
  return new RegExp(`^${dateSource}T(?:${timeRegex})$`);
}
var string = (params) => {
  const regex = params ? `[\\s\\S]{${params?.minimum ?? 0},${params?.maximum ?? ""}}` : `[\\s\\S]*`;
  return new RegExp(`^${regex}$`);
};
var integer = /^\d+$/;
var number = /^-?\d+(?:\.\d+)?/i;
var boolean = /true|false/i;
var _null = /null/i;
var lowercase = /^[^A-Z]*$/;
var uppercase = /^[^a-z]*$/;

// node_modules/zod/v4/core/checks.js
var $ZodCheck = /* @__PURE__ */ $constructor("$ZodCheck", (inst, def) => {
  var _a;
  inst._zod ?? (inst._zod = {});
  inst._zod.def = def;
  (_a = inst._zod).onattach ?? (_a.onattach = []);
});
var numericOriginMap = {
  number: "number",
  bigint: "bigint",
  object: "date"
};
var $ZodCheckLessThan = /* @__PURE__ */ $constructor("$ZodCheckLessThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    const curr = (def.inclusive ? bag.maximum : bag.exclusiveMaximum) ?? Number.POSITIVE_INFINITY;
    if (def.value < curr) {
      if (def.inclusive)
        bag.maximum = def.value;
      else
        bag.exclusiveMaximum = def.value;
    }
  });
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value <= def.value : payload.value < def.value) {
      return;
    }
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckGreaterThan = /* @__PURE__ */ $constructor("$ZodCheckGreaterThan", (inst, def) => {
  $ZodCheck.init(inst, def);
  const origin = numericOriginMap[typeof def.value];
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    const curr = (def.inclusive ? bag.minimum : bag.exclusiveMinimum) ?? Number.NEGATIVE_INFINITY;
    if (def.value > curr) {
      if (def.inclusive)
        bag.minimum = def.value;
      else
        bag.exclusiveMinimum = def.value;
    }
  });
  inst._zod.check = (payload) => {
    if (def.inclusive ? payload.value >= def.value : payload.value > def.value) {
      return;
    }
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: def.value,
      input: payload.value,
      inclusive: def.inclusive,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMultipleOf = /* @__PURE__ */ $constructor("$ZodCheckMultipleOf", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.onattach.push((inst) => {
    var _a;
    (_a = inst._zod.bag).multipleOf ?? (_a.multipleOf = def.value);
  });
  inst._zod.check = (payload) => {
    if (typeof payload.value !== typeof def.value)
      throw new Error("Cannot mix number and bigint in multiple_of check.");
    const isMultiple = typeof payload.value === "bigint" ? payload.value % def.value === BigInt(0) : floatSafeRemainder(payload.value, def.value) === 0;
    if (isMultiple)
      return;
    payload.issues.push({
      origin: typeof payload.value,
      code: "not_multiple_of",
      divisor: def.value,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckNumberFormat = /* @__PURE__ */ $constructor("$ZodCheckNumberFormat", (inst, def) => {
  $ZodCheck.init(inst, def);
  def.format = def.format || "float64";
  const isInt = def.format?.includes("int");
  const origin = isInt ? "int" : "number";
  const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.format = def.format;
    bag.minimum = minimum;
    bag.maximum = maximum;
    if (isInt)
      bag.pattern = integer;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    if (isInt) {
      if (!Number.isInteger(input)) {
        payload.issues.push({
          expected: origin,
          format: def.format,
          code: "invalid_type",
          input,
          inst
        });
        return;
      }
      if (!Number.isSafeInteger(input)) {
        if (input > 0) {
          payload.issues.push({
            input,
            code: "too_big",
            maximum: Number.MAX_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            continue: !def.abort
          });
        } else {
          payload.issues.push({
            input,
            code: "too_small",
            minimum: Number.MIN_SAFE_INTEGER,
            note: "Integers must be within the safe integer range.",
            inst,
            origin,
            continue: !def.abort
          });
        }
        return;
      }
    }
    if (input < minimum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_small",
        minimum,
        inclusive: true,
        inst,
        continue: !def.abort
      });
    }
    if (input > maximum) {
      payload.issues.push({
        origin: "number",
        input,
        code: "too_big",
        maximum,
        inst
      });
    }
  };
});
var $ZodCheckMaxLength = /* @__PURE__ */ $constructor("$ZodCheckMaxLength", (inst, def) => {
  var _a;
  $ZodCheck.init(inst, def);
  (_a = inst._zod.def).when ?? (_a.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== undefined;
  });
  inst._zod.onattach.push((inst) => {
    const curr = inst._zod.bag.maximum ?? Number.POSITIVE_INFINITY;
    if (def.maximum < curr)
      inst._zod.bag.maximum = def.maximum;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length <= def.maximum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_big",
      maximum: def.maximum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckMinLength = /* @__PURE__ */ $constructor("$ZodCheckMinLength", (inst, def) => {
  var _a;
  $ZodCheck.init(inst, def);
  (_a = inst._zod.def).when ?? (_a.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== undefined;
  });
  inst._zod.onattach.push((inst) => {
    const curr = inst._zod.bag.minimum ?? Number.NEGATIVE_INFINITY;
    if (def.minimum > curr)
      inst._zod.bag.minimum = def.minimum;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length >= def.minimum)
      return;
    const origin = getLengthableOrigin(input);
    payload.issues.push({
      origin,
      code: "too_small",
      minimum: def.minimum,
      inclusive: true,
      input,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckLengthEquals = /* @__PURE__ */ $constructor("$ZodCheckLengthEquals", (inst, def) => {
  var _a;
  $ZodCheck.init(inst, def);
  (_a = inst._zod.def).when ?? (_a.when = (payload) => {
    const val = payload.value;
    return !nullish(val) && val.length !== undefined;
  });
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.minimum = def.length;
    bag.maximum = def.length;
    bag.length = def.length;
  });
  inst._zod.check = (payload) => {
    const input = payload.value;
    const length = input.length;
    if (length === def.length)
      return;
    const origin = getLengthableOrigin(input);
    const tooBig = length > def.length;
    payload.issues.push({
      origin,
      ...tooBig ? { code: "too_big", maximum: def.length } : { code: "too_small", minimum: def.length },
      inclusive: true,
      exact: true,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStringFormat = /* @__PURE__ */ $constructor("$ZodCheckStringFormat", (inst, def) => {
  var _a, _b;
  $ZodCheck.init(inst, def);
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.format = def.format;
    if (def.pattern) {
      bag.patterns ?? (bag.patterns = new Set);
      bag.patterns.add(def.pattern);
    }
  });
  if (def.pattern)
    (_a = inst._zod).check ?? (_a.check = (payload) => {
      def.pattern.lastIndex = 0;
      if (def.pattern.test(payload.value))
        return;
      payload.issues.push({
        origin: "string",
        code: "invalid_format",
        format: def.format,
        input: payload.value,
        ...def.pattern ? { pattern: def.pattern.toString() } : {},
        inst,
        continue: !def.abort
      });
    });
  else
    (_b = inst._zod).check ?? (_b.check = () => {});
});
var $ZodCheckRegex = /* @__PURE__ */ $constructor("$ZodCheckRegex", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    def.pattern.lastIndex = 0;
    if (def.pattern.test(payload.value))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "regex",
      input: payload.value,
      pattern: def.pattern.toString(),
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckLowerCase = /* @__PURE__ */ $constructor("$ZodCheckLowerCase", (inst, def) => {
  def.pattern ?? (def.pattern = lowercase);
  $ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckUpperCase = /* @__PURE__ */ $constructor("$ZodCheckUpperCase", (inst, def) => {
  def.pattern ?? (def.pattern = uppercase);
  $ZodCheckStringFormat.init(inst, def);
});
var $ZodCheckIncludes = /* @__PURE__ */ $constructor("$ZodCheckIncludes", (inst, def) => {
  $ZodCheck.init(inst, def);
  const escapedRegex = escapeRegex(def.includes);
  const pattern = new RegExp(typeof def.position === "number" ? `^.{${def.position}}${escapedRegex}` : escapedRegex);
  def.pattern = pattern;
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.patterns ?? (bag.patterns = new Set);
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.includes(def.includes, def.position))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "includes",
      includes: def.includes,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckStartsWith = /* @__PURE__ */ $constructor("$ZodCheckStartsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.patterns ?? (bag.patterns = new Set);
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.startsWith(def.prefix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "starts_with",
      prefix: def.prefix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckEndsWith = /* @__PURE__ */ $constructor("$ZodCheckEndsWith", (inst, def) => {
  $ZodCheck.init(inst, def);
  const pattern = new RegExp(`.*${escapeRegex(def.suffix)}$`);
  def.pattern ?? (def.pattern = pattern);
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.patterns ?? (bag.patterns = new Set);
    bag.patterns.add(pattern);
  });
  inst._zod.check = (payload) => {
    if (payload.value.endsWith(def.suffix))
      return;
    payload.issues.push({
      origin: "string",
      code: "invalid_format",
      format: "ends_with",
      suffix: def.suffix,
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodCheckOverwrite = /* @__PURE__ */ $constructor("$ZodCheckOverwrite", (inst, def) => {
  $ZodCheck.init(inst, def);
  inst._zod.check = (payload) => {
    payload.value = def.tx(payload.value);
  };
});

// node_modules/zod/v4/core/doc.js
class Doc {
  constructor(args = []) {
    this.content = [];
    this.indent = 0;
    if (this)
      this.args = args;
  }
  indented(fn) {
    this.indent += 1;
    fn(this);
    this.indent -= 1;
  }
  write(arg) {
    if (typeof arg === "function") {
      arg(this, { execution: "sync" });
      arg(this, { execution: "async" });
      return;
    }
    const content = arg;
    const lines = content.split(`
`).filter((x) => x);
    const minIndent = Math.min(...lines.map((x) => x.length - x.trimStart().length));
    const dedented = lines.map((x) => x.slice(minIndent)).map((x) => " ".repeat(this.indent * 2) + x);
    for (const line of dedented) {
      this.content.push(line);
    }
  }
  compile() {
    const F = Function;
    const args = this?.args;
    const content = this?.content ?? [``];
    const lines = [...content.map((x) => `  ${x}`)];
    return new F(...args, lines.join(`
`));
  }
}

// node_modules/zod/v4/core/versions.js
var version = {
  major: 4,
  minor: 0,
  patch: 0
};

// node_modules/zod/v4/core/schemas.js
var $ZodType = /* @__PURE__ */ $constructor("$ZodType", (inst, def) => {
  var _a;
  inst ?? (inst = {});
  inst._zod.def = def;
  inst._zod.bag = inst._zod.bag || {};
  inst._zod.version = version;
  const checks = [...inst._zod.def.checks ?? []];
  if (inst._zod.traits.has("$ZodCheck")) {
    checks.unshift(inst);
  }
  for (const ch of checks) {
    for (const fn of ch._zod.onattach) {
      fn(inst);
    }
  }
  if (checks.length === 0) {
    (_a = inst._zod).deferred ?? (_a.deferred = []);
    inst._zod.deferred?.push(() => {
      inst._zod.run = inst._zod.parse;
    });
  } else {
    const runChecks = (payload, checks, ctx) => {
      let isAborted = aborted(payload);
      let asyncResult;
      for (const ch of checks) {
        if (ch._zod.def.when) {
          const shouldRun = ch._zod.def.when(payload);
          if (!shouldRun)
            continue;
        } else if (isAborted) {
          continue;
        }
        const currLen = payload.issues.length;
        const _ = ch._zod.check(payload);
        if (_ instanceof Promise && ctx?.async === false) {
          throw new $ZodAsyncError;
        }
        if (asyncResult || _ instanceof Promise) {
          asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
            await _;
            const nextLen = payload.issues.length;
            if (nextLen === currLen)
              return;
            if (!isAborted)
              isAborted = aborted(payload, currLen);
          });
        } else {
          const nextLen = payload.issues.length;
          if (nextLen === currLen)
            continue;
          if (!isAborted)
            isAborted = aborted(payload, currLen);
        }
      }
      if (asyncResult) {
        return asyncResult.then(() => {
          return payload;
        });
      }
      return payload;
    };
    inst._zod.run = (payload, ctx) => {
      const result = inst._zod.parse(payload, ctx);
      if (result instanceof Promise) {
        if (ctx.async === false)
          throw new $ZodAsyncError;
        return result.then((result) => runChecks(result, checks, ctx));
      }
      return runChecks(result, checks, ctx);
    };
  }
  inst["~standard"] = {
    validate: (value) => {
      try {
        const r = safeParse(inst, value);
        return r.success ? { value: r.data } : { issues: r.error?.issues };
      } catch (_) {
        return safeParseAsync(inst, value).then((r) => r.success ? { value: r.data } : { issues: r.error?.issues });
      }
    },
    vendor: "zod",
    version: 1
  };
});
var $ZodString = /* @__PURE__ */ $constructor("$ZodString", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = [...inst?._zod.bag?.patterns ?? []].pop() ?? string(inst._zod.bag);
  inst._zod.parse = (payload, _) => {
    if (def.coerce)
      try {
        payload.value = String(payload.value);
      } catch (_) {}
    if (typeof payload.value === "string")
      return payload;
    payload.issues.push({
      expected: "string",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
var $ZodStringFormat = /* @__PURE__ */ $constructor("$ZodStringFormat", (inst, def) => {
  $ZodCheckStringFormat.init(inst, def);
  $ZodString.init(inst, def);
});
var $ZodGUID = /* @__PURE__ */ $constructor("$ZodGUID", (inst, def) => {
  def.pattern ?? (def.pattern = guid);
  $ZodStringFormat.init(inst, def);
});
var $ZodUUID = /* @__PURE__ */ $constructor("$ZodUUID", (inst, def) => {
  if (def.version) {
    const versionMap = {
      v1: 1,
      v2: 2,
      v3: 3,
      v4: 4,
      v5: 5,
      v6: 6,
      v7: 7,
      v8: 8
    };
    const v = versionMap[def.version];
    if (v === undefined)
      throw new Error(`Invalid UUID version: "${def.version}"`);
    def.pattern ?? (def.pattern = uuid(v));
  } else
    def.pattern ?? (def.pattern = uuid());
  $ZodStringFormat.init(inst, def);
});
var $ZodEmail = /* @__PURE__ */ $constructor("$ZodEmail", (inst, def) => {
  def.pattern ?? (def.pattern = email);
  $ZodStringFormat.init(inst, def);
});
var $ZodURL = /* @__PURE__ */ $constructor("$ZodURL", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    try {
      const orig = payload.value;
      const url = new URL(orig);
      const href = url.href;
      if (def.hostname) {
        def.hostname.lastIndex = 0;
        if (!def.hostname.test(url.hostname)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid hostname",
            pattern: hostname.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        }
      }
      if (def.protocol) {
        def.protocol.lastIndex = 0;
        if (!def.protocol.test(url.protocol.endsWith(":") ? url.protocol.slice(0, -1) : url.protocol)) {
          payload.issues.push({
            code: "invalid_format",
            format: "url",
            note: "Invalid protocol",
            pattern: def.protocol.source,
            input: payload.value,
            inst,
            continue: !def.abort
          });
        }
      }
      if (!orig.endsWith("/") && href.endsWith("/")) {
        payload.value = href.slice(0, -1);
      } else {
        payload.value = href;
      }
      return;
    } catch (_) {
      payload.issues.push({
        code: "invalid_format",
        format: "url",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodEmoji = /* @__PURE__ */ $constructor("$ZodEmoji", (inst, def) => {
  def.pattern ?? (def.pattern = emoji());
  $ZodStringFormat.init(inst, def);
});
var $ZodNanoID = /* @__PURE__ */ $constructor("$ZodNanoID", (inst, def) => {
  def.pattern ?? (def.pattern = nanoid);
  $ZodStringFormat.init(inst, def);
});
var $ZodCUID = /* @__PURE__ */ $constructor("$ZodCUID", (inst, def) => {
  def.pattern ?? (def.pattern = cuid);
  $ZodStringFormat.init(inst, def);
});
var $ZodCUID2 = /* @__PURE__ */ $constructor("$ZodCUID2", (inst, def) => {
  def.pattern ?? (def.pattern = cuid2);
  $ZodStringFormat.init(inst, def);
});
var $ZodULID = /* @__PURE__ */ $constructor("$ZodULID", (inst, def) => {
  def.pattern ?? (def.pattern = ulid);
  $ZodStringFormat.init(inst, def);
});
var $ZodXID = /* @__PURE__ */ $constructor("$ZodXID", (inst, def) => {
  def.pattern ?? (def.pattern = xid);
  $ZodStringFormat.init(inst, def);
});
var $ZodKSUID = /* @__PURE__ */ $constructor("$ZodKSUID", (inst, def) => {
  def.pattern ?? (def.pattern = ksuid);
  $ZodStringFormat.init(inst, def);
});
var $ZodISODateTime = /* @__PURE__ */ $constructor("$ZodISODateTime", (inst, def) => {
  def.pattern ?? (def.pattern = datetime(def));
  $ZodStringFormat.init(inst, def);
});
var $ZodISODate = /* @__PURE__ */ $constructor("$ZodISODate", (inst, def) => {
  def.pattern ?? (def.pattern = date);
  $ZodStringFormat.init(inst, def);
});
var $ZodISOTime = /* @__PURE__ */ $constructor("$ZodISOTime", (inst, def) => {
  def.pattern ?? (def.pattern = time(def));
  $ZodStringFormat.init(inst, def);
});
var $ZodISODuration = /* @__PURE__ */ $constructor("$ZodISODuration", (inst, def) => {
  def.pattern ?? (def.pattern = duration);
  $ZodStringFormat.init(inst, def);
});
var $ZodIPv4 = /* @__PURE__ */ $constructor("$ZodIPv4", (inst, def) => {
  def.pattern ?? (def.pattern = ipv4);
  $ZodStringFormat.init(inst, def);
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.format = `ipv4`;
  });
});
var $ZodIPv6 = /* @__PURE__ */ $constructor("$ZodIPv6", (inst, def) => {
  def.pattern ?? (def.pattern = ipv6);
  $ZodStringFormat.init(inst, def);
  inst._zod.onattach.push((inst) => {
    const bag = inst._zod.bag;
    bag.format = `ipv6`;
  });
  inst._zod.check = (payload) => {
    try {
      new URL(`http://[${payload.value}]`);
    } catch {
      payload.issues.push({
        code: "invalid_format",
        format: "ipv6",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
var $ZodCIDRv4 = /* @__PURE__ */ $constructor("$ZodCIDRv4", (inst, def) => {
  def.pattern ?? (def.pattern = cidrv4);
  $ZodStringFormat.init(inst, def);
});
var $ZodCIDRv6 = /* @__PURE__ */ $constructor("$ZodCIDRv6", (inst, def) => {
  def.pattern ?? (def.pattern = cidrv6);
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    const [address, prefix] = payload.value.split("/");
    try {
      if (!prefix)
        throw new Error;
      const prefixNum = Number(prefix);
      if (`${prefixNum}` !== prefix)
        throw new Error;
      if (prefixNum < 0 || prefixNum > 128)
        throw new Error;
      new URL(`http://[${address}]`);
    } catch {
      payload.issues.push({
        code: "invalid_format",
        format: "cidrv6",
        input: payload.value,
        inst,
        continue: !def.abort
      });
    }
  };
});
function isValidBase64(data) {
  if (data === "")
    return true;
  if (data.length % 4 !== 0)
    return false;
  try {
    atob(data);
    return true;
  } catch {
    return false;
  }
}
var $ZodBase64 = /* @__PURE__ */ $constructor("$ZodBase64", (inst, def) => {
  def.pattern ?? (def.pattern = base64);
  $ZodStringFormat.init(inst, def);
  inst._zod.onattach.push((inst) => {
    inst._zod.bag.contentEncoding = "base64";
  });
  inst._zod.check = (payload) => {
    if (isValidBase64(payload.value))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "base64",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
function isValidBase64URL(data) {
  if (!base64url.test(data))
    return false;
  const base64 = data.replace(/[-_]/g, (c) => c === "-" ? "+" : "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  return isValidBase64(padded);
}
var $ZodBase64URL = /* @__PURE__ */ $constructor("$ZodBase64URL", (inst, def) => {
  def.pattern ?? (def.pattern = base64url);
  $ZodStringFormat.init(inst, def);
  inst._zod.onattach.push((inst) => {
    inst._zod.bag.contentEncoding = "base64url";
  });
  inst._zod.check = (payload) => {
    if (isValidBase64URL(payload.value))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "base64url",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodE164 = /* @__PURE__ */ $constructor("$ZodE164", (inst, def) => {
  def.pattern ?? (def.pattern = e164);
  $ZodStringFormat.init(inst, def);
});
function isValidJWT(token, algorithm = null) {
  try {
    const tokensParts = token.split(".");
    if (tokensParts.length !== 3)
      return false;
    const [header] = tokensParts;
    if (!header)
      return false;
    const parsedHeader = JSON.parse(atob(header));
    if ("typ" in parsedHeader && parsedHeader?.typ !== "JWT")
      return false;
    if (!parsedHeader.alg)
      return false;
    if (algorithm && (!("alg" in parsedHeader) || parsedHeader.alg !== algorithm))
      return false;
    return true;
  } catch {
    return false;
  }
}
var $ZodJWT = /* @__PURE__ */ $constructor("$ZodJWT", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  inst._zod.check = (payload) => {
    if (isValidJWT(payload.value, def.alg))
      return;
    payload.issues.push({
      code: "invalid_format",
      format: "jwt",
      input: payload.value,
      inst,
      continue: !def.abort
    });
  };
});
var $ZodNumber = /* @__PURE__ */ $constructor("$ZodNumber", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = inst._zod.bag.pattern ?? number;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Number(payload.value);
      } catch (_) {}
    const input = payload.value;
    if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) {
      return payload;
    }
    const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? "Infinity" : undefined : undefined;
    payload.issues.push({
      expected: "number",
      code: "invalid_type",
      input,
      inst,
      ...received ? { received } : {}
    });
    return payload;
  };
});
var $ZodNumberFormat = /* @__PURE__ */ $constructor("$ZodNumber", (inst, def) => {
  $ZodCheckNumberFormat.init(inst, def);
  $ZodNumber.init(inst, def);
});
var $ZodBoolean = /* @__PURE__ */ $constructor("$ZodBoolean", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = boolean;
  inst._zod.parse = (payload, _ctx) => {
    if (def.coerce)
      try {
        payload.value = Boolean(payload.value);
      } catch (_) {}
    const input = payload.value;
    if (typeof input === "boolean")
      return payload;
    payload.issues.push({
      expected: "boolean",
      code: "invalid_type",
      input,
      inst
    });
    return payload;
  };
});
var $ZodNull = /* @__PURE__ */ $constructor("$ZodNull", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.pattern = _null;
  inst._zod.values = new Set([null]);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (input === null)
      return payload;
    payload.issues.push({
      expected: "null",
      code: "invalid_type",
      input,
      inst
    });
    return payload;
  };
});
var $ZodUnknown = /* @__PURE__ */ $constructor("$ZodUnknown", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload) => payload;
});
var $ZodNever = /* @__PURE__ */ $constructor("$ZodNever", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _ctx) => {
    payload.issues.push({
      expected: "never",
      code: "invalid_type",
      input: payload.value,
      inst
    });
    return payload;
  };
});
function handleArrayResult(result, final, index) {
  if (result.issues.length) {
    final.issues.push(...prefixIssues(index, result.issues));
  }
  final.value[index] = result.value;
}
var $ZodArray = /* @__PURE__ */ $constructor("$ZodArray", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!Array.isArray(input)) {
      payload.issues.push({
        expected: "array",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    payload.value = Array(input.length);
    const proms = [];
    for (let i = 0;i < input.length; i++) {
      const item = input[i];
      const result = def.element._zod.run({
        value: item,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        proms.push(result.then((result) => handleArrayResult(result, payload, i)));
      } else {
        handleArrayResult(result, payload, i);
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
});
function handleObjectResult(result, final, key) {
  if (result.issues.length) {
    final.issues.push(...prefixIssues(key, result.issues));
  }
  final.value[key] = result.value;
}
function handleOptionalObjectResult(result, final, key, input) {
  if (result.issues.length) {
    if (input[key] === undefined) {
      if (key in input) {
        final.value[key] = undefined;
      } else {
        final.value[key] = result.value;
      }
    } else {
      final.issues.push(...prefixIssues(key, result.issues));
    }
  } else if (result.value === undefined) {
    if (key in input)
      final.value[key] = undefined;
  } else {
    final.value[key] = result.value;
  }
}
var $ZodObject = /* @__PURE__ */ $constructor("$ZodObject", (inst, def) => {
  $ZodType.init(inst, def);
  const _normalized = cached(() => {
    const keys = Object.keys(def.shape);
    for (const k of keys) {
      if (!(def.shape[k] instanceof $ZodType)) {
        throw new Error(`Invalid element at key "${k}": expected a Zod schema`);
      }
    }
    const okeys = optionalKeys(def.shape);
    return {
      shape: def.shape,
      keys,
      keySet: new Set(keys),
      numKeys: keys.length,
      optionalKeys: new Set(okeys)
    };
  });
  defineLazy(inst._zod, "propValues", () => {
    const shape = def.shape;
    const propValues = {};
    for (const key in shape) {
      const field = shape[key]._zod;
      if (field.values) {
        propValues[key] ?? (propValues[key] = new Set);
        for (const v of field.values)
          propValues[key].add(v);
      }
    }
    return propValues;
  });
  const generateFastpass = (shape) => {
    const doc = new Doc(["shape", "payload", "ctx"]);
    const normalized = _normalized.value;
    const parseStr = (key) => {
      const k = esc(key);
      return `shape[${k}]._zod.run({ value: input[${k}], issues: [] }, ctx)`;
    };
    doc.write(`const input = payload.value;`);
    const ids = Object.create(null);
    let counter = 0;
    for (const key of normalized.keys) {
      ids[key] = `key_${counter++}`;
    }
    doc.write(`const newResult = {}`);
    for (const key of normalized.keys) {
      if (normalized.optionalKeys.has(key)) {
        const id = ids[key];
        doc.write(`const ${id} = ${parseStr(key)};`);
        const k = esc(key);
        doc.write(`
        if (${id}.issues.length) {
          if (input[${k}] === undefined) {
            if (${k} in input) {
              newResult[${k}] = undefined;
            }
          } else {
            payload.issues = payload.issues.concat(
              ${id}.issues.map((iss) => ({
                ...iss,
                path: iss.path ? [${k}, ...iss.path] : [${k}],
              }))
            );
          }
        } else if (${id}.value === undefined) {
          if (${k} in input) newResult[${k}] = undefined;
        } else {
          newResult[${k}] = ${id}.value;
        }
        `);
      } else {
        const id = ids[key];
        doc.write(`const ${id} = ${parseStr(key)};`);
        doc.write(`
          if (${id}.issues.length) payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
            ...iss,
            path: iss.path ? [${esc(key)}, ...iss.path] : [${esc(key)}]
          })));`);
        doc.write(`newResult[${esc(key)}] = ${id}.value`);
      }
    }
    doc.write(`payload.value = newResult;`);
    doc.write(`return payload;`);
    const fn = doc.compile();
    return (payload, ctx) => fn(shape, payload, ctx);
  };
  let fastpass;
  const isObject2 = isObject;
  const jit = !globalConfig.jitless;
  const allowsEval2 = allowsEval;
  const fastEnabled = jit && allowsEval2.value;
  const catchall = def.catchall;
  let value;
  inst._zod.parse = (payload, ctx) => {
    value ?? (value = _normalized.value);
    const input = payload.value;
    if (!isObject2(input)) {
      payload.issues.push({
        expected: "object",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    const proms = [];
    if (jit && fastEnabled && ctx?.async === false && ctx.jitless !== true) {
      if (!fastpass)
        fastpass = generateFastpass(def.shape);
      payload = fastpass(payload, ctx);
    } else {
      payload.value = {};
      const shape = value.shape;
      for (const key of value.keys) {
        const el = shape[key];
        const r = el._zod.run({ value: input[key], issues: [] }, ctx);
        const isOptional = el._zod.optin === "optional" && el._zod.optout === "optional";
        if (r instanceof Promise) {
          proms.push(r.then((r) => isOptional ? handleOptionalObjectResult(r, payload, key, input) : handleObjectResult(r, payload, key)));
        } else if (isOptional) {
          handleOptionalObjectResult(r, payload, key, input);
        } else {
          handleObjectResult(r, payload, key);
        }
      }
    }
    if (!catchall) {
      return proms.length ? Promise.all(proms).then(() => payload) : payload;
    }
    const unrecognized = [];
    const keySet = value.keySet;
    const _catchall = catchall._zod;
    const t = _catchall.def.type;
    for (const key of Object.keys(input)) {
      if (keySet.has(key))
        continue;
      if (t === "never") {
        unrecognized.push(key);
        continue;
      }
      const r = _catchall.run({ value: input[key], issues: [] }, ctx);
      if (r instanceof Promise) {
        proms.push(r.then((r) => handleObjectResult(r, payload, key)));
      } else {
        handleObjectResult(r, payload, key);
      }
    }
    if (unrecognized.length) {
      payload.issues.push({
        code: "unrecognized_keys",
        keys: unrecognized,
        input,
        inst
      });
    }
    if (!proms.length)
      return payload;
    return Promise.all(proms).then(() => {
      return payload;
    });
  };
});
function handleUnionResults(results, final, inst, ctx) {
  for (const result of results) {
    if (result.issues.length === 0) {
      final.value = result.value;
      return final;
    }
  }
  final.issues.push({
    code: "invalid_union",
    input: final.value,
    inst,
    errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
  });
  return final;
}
var $ZodUnion = /* @__PURE__ */ $constructor("$ZodUnion", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "optin", () => def.options.some((o) => o._zod.optin === "optional") ? "optional" : undefined);
  defineLazy(inst._zod, "optout", () => def.options.some((o) => o._zod.optout === "optional") ? "optional" : undefined);
  defineLazy(inst._zod, "values", () => {
    if (def.options.every((o) => o._zod.values)) {
      return new Set(def.options.flatMap((option) => Array.from(option._zod.values)));
    }
    return;
  });
  defineLazy(inst._zod, "pattern", () => {
    if (def.options.every((o) => o._zod.pattern)) {
      const patterns = def.options.map((o) => o._zod.pattern);
      return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
    }
    return;
  });
  inst._zod.parse = (payload, ctx) => {
    let async = false;
    const results = [];
    for (const option of def.options) {
      const result = option._zod.run({
        value: payload.value,
        issues: []
      }, ctx);
      if (result instanceof Promise) {
        results.push(result);
        async = true;
      } else {
        if (result.issues.length === 0)
          return result;
        results.push(result);
      }
    }
    if (!async)
      return handleUnionResults(results, payload, inst, ctx);
    return Promise.all(results).then((results) => {
      return handleUnionResults(results, payload, inst, ctx);
    });
  };
});
var $ZodDiscriminatedUnion = /* @__PURE__ */ $constructor("$ZodDiscriminatedUnion", (inst, def) => {
  $ZodUnion.init(inst, def);
  const _super = inst._zod.parse;
  defineLazy(inst._zod, "propValues", () => {
    const propValues = {};
    for (const option of def.options) {
      const pv = option._zod.propValues;
      if (!pv || Object.keys(pv).length === 0)
        throw new Error(`Invalid discriminated union option at index "${def.options.indexOf(option)}"`);
      for (const [k, v] of Object.entries(pv)) {
        if (!propValues[k])
          propValues[k] = new Set;
        for (const val of v) {
          propValues[k].add(val);
        }
      }
    }
    return propValues;
  });
  const disc = cached(() => {
    const opts = def.options;
    const map = new Map;
    for (const o of opts) {
      const values = o._zod.propValues[def.discriminator];
      if (!values || values.size === 0)
        throw new Error(`Invalid discriminated union option at index "${def.options.indexOf(o)}"`);
      for (const v of values) {
        if (map.has(v)) {
          throw new Error(`Duplicate discriminator value "${String(v)}"`);
        }
        map.set(v, o);
      }
    }
    return map;
  });
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!isObject(input)) {
      payload.issues.push({
        code: "invalid_type",
        expected: "object",
        input,
        inst
      });
      return payload;
    }
    const opt = disc.value.get(input?.[def.discriminator]);
    if (opt) {
      return opt._zod.run(payload, ctx);
    }
    if (def.unionFallback) {
      return _super(payload, ctx);
    }
    payload.issues.push({
      code: "invalid_union",
      errors: [],
      note: "No matching discriminator",
      input,
      path: [def.discriminator],
      inst
    });
    return payload;
  };
});
var $ZodIntersection = /* @__PURE__ */ $constructor("$ZodIntersection", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    const left = def.left._zod.run({ value: input, issues: [] }, ctx);
    const right = def.right._zod.run({ value: input, issues: [] }, ctx);
    const async = left instanceof Promise || right instanceof Promise;
    if (async) {
      return Promise.all([left, right]).then(([left, right]) => {
        return handleIntersectionResults(payload, left, right);
      });
    }
    return handleIntersectionResults(payload, left, right);
  };
});
function mergeValues(a, b) {
  if (a === b) {
    return { valid: true, data: a };
  }
  if (a instanceof Date && b instanceof Date && +a === +b) {
    return { valid: true, data: a };
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const bKeys = Object.keys(b);
    const sharedKeys = Object.keys(a).filter((key) => bKeys.indexOf(key) !== -1);
    const newObj = { ...a, ...b };
    for (const key of sharedKeys) {
      const sharedValue = mergeValues(a[key], b[key]);
      if (!sharedValue.valid) {
        return {
          valid: false,
          mergeErrorPath: [key, ...sharedValue.mergeErrorPath]
        };
      }
      newObj[key] = sharedValue.data;
    }
    return { valid: true, data: newObj };
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      return { valid: false, mergeErrorPath: [] };
    }
    const newArray = [];
    for (let index = 0;index < a.length; index++) {
      const itemA = a[index];
      const itemB = b[index];
      const sharedValue = mergeValues(itemA, itemB);
      if (!sharedValue.valid) {
        return {
          valid: false,
          mergeErrorPath: [index, ...sharedValue.mergeErrorPath]
        };
      }
      newArray.push(sharedValue.data);
    }
    return { valid: true, data: newArray };
  }
  return { valid: false, mergeErrorPath: [] };
}
function handleIntersectionResults(result, left, right) {
  if (left.issues.length) {
    result.issues.push(...left.issues);
  }
  if (right.issues.length) {
    result.issues.push(...right.issues);
  }
  if (aborted(result))
    return result;
  const merged = mergeValues(left.value, right.value);
  if (!merged.valid) {
    throw new Error(`Unmergable intersection. Error path: ` + `${JSON.stringify(merged.mergeErrorPath)}`);
  }
  result.value = merged.data;
  return result;
}
var $ZodRecord = /* @__PURE__ */ $constructor("$ZodRecord", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, ctx) => {
    const input = payload.value;
    if (!isPlainObject(input)) {
      payload.issues.push({
        expected: "record",
        code: "invalid_type",
        input,
        inst
      });
      return payload;
    }
    const proms = [];
    if (def.keyType._zod.values) {
      const values = def.keyType._zod.values;
      payload.value = {};
      for (const key of values) {
        if (typeof key === "string" || typeof key === "number" || typeof key === "symbol") {
          const result = def.valueType._zod.run({ value: input[key], issues: [] }, ctx);
          if (result instanceof Promise) {
            proms.push(result.then((result) => {
              if (result.issues.length) {
                payload.issues.push(...prefixIssues(key, result.issues));
              }
              payload.value[key] = result.value;
            }));
          } else {
            if (result.issues.length) {
              payload.issues.push(...prefixIssues(key, result.issues));
            }
            payload.value[key] = result.value;
          }
        }
      }
      let unrecognized;
      for (const key in input) {
        if (!values.has(key)) {
          unrecognized = unrecognized ?? [];
          unrecognized.push(key);
        }
      }
      if (unrecognized && unrecognized.length > 0) {
        payload.issues.push({
          code: "unrecognized_keys",
          input,
          inst,
          keys: unrecognized
        });
      }
    } else {
      payload.value = {};
      for (const key of Reflect.ownKeys(input)) {
        if (key === "__proto__")
          continue;
        const keyResult = def.keyType._zod.run({ value: key, issues: [] }, ctx);
        if (keyResult instanceof Promise) {
          throw new Error("Async schemas not supported in object keys currently");
        }
        if (keyResult.issues.length) {
          payload.issues.push({
            origin: "record",
            code: "invalid_key",
            issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
            input: key,
            path: [key],
            inst
          });
          payload.value[keyResult.value] = keyResult.value;
          continue;
        }
        const result = def.valueType._zod.run({ value: input[key], issues: [] }, ctx);
        if (result instanceof Promise) {
          proms.push(result.then((result) => {
            if (result.issues.length) {
              payload.issues.push(...prefixIssues(key, result.issues));
            }
            payload.value[keyResult.value] = result.value;
          }));
        } else {
          if (result.issues.length) {
            payload.issues.push(...prefixIssues(key, result.issues));
          }
          payload.value[keyResult.value] = result.value;
        }
      }
    }
    if (proms.length) {
      return Promise.all(proms).then(() => payload);
    }
    return payload;
  };
});
var $ZodEnum = /* @__PURE__ */ $constructor("$ZodEnum", (inst, def) => {
  $ZodType.init(inst, def);
  const values = getEnumValues(def.entries);
  inst._zod.values = new Set(values);
  inst._zod.pattern = new RegExp(`^(${values.filter((k) => propertyKeyTypes.has(typeof k)).map((o) => typeof o === "string" ? escapeRegex(o) : o.toString()).join("|")})$`);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (inst._zod.values.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values,
      input,
      inst
    });
    return payload;
  };
});
var $ZodLiteral = /* @__PURE__ */ $constructor("$ZodLiteral", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.values = new Set(def.values);
  inst._zod.pattern = new RegExp(`^(${def.values.map((o) => typeof o === "string" ? escapeRegex(o) : o ? o.toString() : String(o)).join("|")})$`);
  inst._zod.parse = (payload, _ctx) => {
    const input = payload.value;
    if (inst._zod.values.has(input)) {
      return payload;
    }
    payload.issues.push({
      code: "invalid_value",
      values: def.values,
      input,
      inst
    });
    return payload;
  };
});
var $ZodTransform = /* @__PURE__ */ $constructor("$ZodTransform", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _ctx) => {
    const _out = def.transform(payload.value, payload);
    if (_ctx.async) {
      const output = _out instanceof Promise ? _out : Promise.resolve(_out);
      return output.then((output) => {
        payload.value = output;
        return payload;
      });
    }
    if (_out instanceof Promise) {
      throw new $ZodAsyncError;
    }
    payload.value = _out;
    return payload;
  };
});
var $ZodOptional = /* @__PURE__ */ $constructor("$ZodOptional", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  inst._zod.optout = "optional";
  defineLazy(inst._zod, "values", () => {
    return def.innerType._zod.values ? new Set([...def.innerType._zod.values, undefined]) : undefined;
  });
  defineLazy(inst._zod, "pattern", () => {
    const pattern = def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : undefined;
  });
  inst._zod.parse = (payload, ctx) => {
    if (def.innerType._zod.optin === "optional") {
      return def.innerType._zod.run(payload, ctx);
    }
    if (payload.value === undefined) {
      return payload;
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNullable = /* @__PURE__ */ $constructor("$ZodNullable", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "optin", () => def.innerType._zod.optin);
  defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
  defineLazy(inst._zod, "pattern", () => {
    const pattern = def.innerType._zod.pattern;
    return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : undefined;
  });
  defineLazy(inst._zod, "values", () => {
    return def.innerType._zod.values ? new Set([...def.innerType._zod.values, null]) : undefined;
  });
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === null)
      return payload;
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodDefault = /* @__PURE__ */ $constructor("$ZodDefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === undefined) {
      payload.value = def.defaultValue;
      return payload;
    }
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result) => handleDefaultResult(result, def));
    }
    return handleDefaultResult(result, def);
  };
});
function handleDefaultResult(payload, def) {
  if (payload.value === undefined) {
    payload.value = def.defaultValue;
  }
  return payload;
}
var $ZodPrefault = /* @__PURE__ */ $constructor("$ZodPrefault", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    if (payload.value === undefined) {
      payload.value = def.defaultValue;
    }
    return def.innerType._zod.run(payload, ctx);
  };
});
var $ZodNonOptional = /* @__PURE__ */ $constructor("$ZodNonOptional", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "values", () => {
    const v = def.innerType._zod.values;
    return v ? new Set([...v].filter((x) => x !== undefined)) : undefined;
  });
  inst._zod.parse = (payload, ctx) => {
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result) => handleNonOptionalResult(result, inst));
    }
    return handleNonOptionalResult(result, inst);
  };
});
function handleNonOptionalResult(payload, inst) {
  if (!payload.issues.length && payload.value === undefined) {
    payload.issues.push({
      code: "invalid_type",
      expected: "nonoptional",
      input: payload.value,
      inst
    });
  }
  return payload;
}
var $ZodCatch = /* @__PURE__ */ $constructor("$ZodCatch", (inst, def) => {
  $ZodType.init(inst, def);
  inst._zod.optin = "optional";
  defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  inst._zod.parse = (payload, ctx) => {
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then((result) => {
        payload.value = result.value;
        if (result.issues.length) {
          payload.value = def.catchValue({
            ...payload,
            error: {
              issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config()))
            },
            input: payload.value
          });
          payload.issues = [];
        }
        return payload;
      });
    }
    payload.value = result.value;
    if (result.issues.length) {
      payload.value = def.catchValue({
        ...payload,
        error: {
          issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config()))
        },
        input: payload.value
      });
      payload.issues = [];
    }
    return payload;
  };
});
var $ZodPipe = /* @__PURE__ */ $constructor("$ZodPipe", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "values", () => def.in._zod.values);
  defineLazy(inst._zod, "optin", () => def.in._zod.optin);
  defineLazy(inst._zod, "optout", () => def.out._zod.optout);
  inst._zod.parse = (payload, ctx) => {
    const left = def.in._zod.run(payload, ctx);
    if (left instanceof Promise) {
      return left.then((left) => handlePipeResult(left, def, ctx));
    }
    return handlePipeResult(left, def, ctx);
  };
});
function handlePipeResult(left, def, ctx) {
  if (aborted(left)) {
    return left;
  }
  return def.out._zod.run({ value: left.value, issues: left.issues }, ctx);
}
var $ZodReadonly = /* @__PURE__ */ $constructor("$ZodReadonly", (inst, def) => {
  $ZodType.init(inst, def);
  defineLazy(inst._zod, "propValues", () => def.innerType._zod.propValues);
  defineLazy(inst._zod, "values", () => def.innerType._zod.values);
  defineLazy(inst._zod, "optin", () => def.innerType._zod.optin);
  defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
  inst._zod.parse = (payload, ctx) => {
    const result = def.innerType._zod.run(payload, ctx);
    if (result instanceof Promise) {
      return result.then(handleReadonlyResult);
    }
    return handleReadonlyResult(result);
  };
});
function handleReadonlyResult(payload) {
  payload.value = Object.freeze(payload.value);
  return payload;
}
var $ZodCustom = /* @__PURE__ */ $constructor("$ZodCustom", (inst, def) => {
  $ZodCheck.init(inst, def);
  $ZodType.init(inst, def);
  inst._zod.parse = (payload, _) => {
    return payload;
  };
  inst._zod.check = (payload) => {
    const input = payload.value;
    const r = def.fn(input);
    if (r instanceof Promise) {
      return r.then((r) => handleRefineResult(r, payload, input, inst));
    }
    handleRefineResult(r, payload, input, inst);
    return;
  };
});
function handleRefineResult(result, payload, input, inst) {
  if (!result) {
    const _iss = {
      code: "custom",
      input,
      inst,
      path: [...inst._zod.def.path ?? []],
      continue: !inst._zod.def.abort
    };
    if (inst._zod.def.params)
      _iss.params = inst._zod.def.params;
    payload.issues.push(issue(_iss));
  }
}
// node_modules/zod/v4/locales/en.js
var parsedType = (data) => {
  const t = typeof data;
  switch (t) {
    case "number": {
      return Number.isNaN(data) ? "NaN" : "number";
    }
    case "object": {
      if (Array.isArray(data)) {
        return "array";
      }
      if (data === null) {
        return "null";
      }
      if (Object.getPrototypeOf(data) !== Object.prototype && data.constructor) {
        return data.constructor.name;
      }
    }
  }
  return t;
};
var error = () => {
  const Sizable = {
    string: { unit: "characters", verb: "to have" },
    file: { unit: "bytes", verb: "to have" },
    array: { unit: "items", verb: "to have" },
    set: { unit: "items", verb: "to have" }
  };
  function getSizing(origin) {
    return Sizable[origin] ?? null;
  }
  const Nouns = {
    regex: "input",
    email: "email address",
    url: "URL",
    emoji: "emoji",
    uuid: "UUID",
    uuidv4: "UUIDv4",
    uuidv6: "UUIDv6",
    nanoid: "nanoid",
    guid: "GUID",
    cuid: "cuid",
    cuid2: "cuid2",
    ulid: "ULID",
    xid: "XID",
    ksuid: "KSUID",
    datetime: "ISO datetime",
    date: "ISO date",
    time: "ISO time",
    duration: "ISO duration",
    ipv4: "IPv4 address",
    ipv6: "IPv6 address",
    cidrv4: "IPv4 range",
    cidrv6: "IPv6 range",
    base64: "base64-encoded string",
    base64url: "base64url-encoded string",
    json_string: "JSON string",
    e164: "E.164 number",
    jwt: "JWT",
    template_literal: "input"
  };
  return (issue) => {
    switch (issue.code) {
      case "invalid_type":
        return `Invalid input: expected ${issue.expected}, received ${parsedType(issue.input)}`;
      case "invalid_value":
        if (issue.values.length === 1)
          return `Invalid input: expected ${stringifyPrimitive(issue.values[0])}`;
        return `Invalid option: expected one of ${joinValues(issue.values, "|")}`;
      case "too_big": {
        const adj = issue.inclusive ? "<=" : "<";
        const sizing = getSizing(issue.origin);
        if (sizing)
          return `Too big: expected ${issue.origin ?? "value"} to have ${adj}${issue.maximum.toString()} ${sizing.unit ?? "elements"}`;
        return `Too big: expected ${issue.origin ?? "value"} to be ${adj}${issue.maximum.toString()}`;
      }
      case "too_small": {
        const adj = issue.inclusive ? ">=" : ">";
        const sizing = getSizing(issue.origin);
        if (sizing) {
          return `Too small: expected ${issue.origin} to have ${adj}${issue.minimum.toString()} ${sizing.unit}`;
        }
        return `Too small: expected ${issue.origin} to be ${adj}${issue.minimum.toString()}`;
      }
      case "invalid_format": {
        const _issue = issue;
        if (_issue.format === "starts_with") {
          return `Invalid string: must start with "${_issue.prefix}"`;
        }
        if (_issue.format === "ends_with")
          return `Invalid string: must end with "${_issue.suffix}"`;
        if (_issue.format === "includes")
          return `Invalid string: must include "${_issue.includes}"`;
        if (_issue.format === "regex")
          return `Invalid string: must match pattern ${_issue.pattern}`;
        return `Invalid ${Nouns[_issue.format] ?? issue.format}`;
      }
      case "not_multiple_of":
        return `Invalid number: must be a multiple of ${issue.divisor}`;
      case "unrecognized_keys":
        return `Unrecognized key${issue.keys.length > 1 ? "s" : ""}: ${joinValues(issue.keys, ", ")}`;
      case "invalid_key":
        return `Invalid key in ${issue.origin}`;
      case "invalid_union":
        return "Invalid input";
      case "invalid_element":
        return `Invalid value in ${issue.origin}`;
      default:
        return `Invalid input`;
    }
  };
};
function en_default() {
  return {
    localeError: error()
  };
}
// node_modules/zod/v4/core/registries.js
var $output = Symbol("ZodOutput");
var $input = Symbol("ZodInput");

class $ZodRegistry {
  constructor() {
    this._map = new Map;
    this._idmap = new Map;
  }
  add(schema, ..._meta) {
    const meta = _meta[0];
    this._map.set(schema, meta);
    if (meta && typeof meta === "object" && "id" in meta) {
      if (this._idmap.has(meta.id)) {
        throw new Error(`ID ${meta.id} already exists in the registry`);
      }
      this._idmap.set(meta.id, schema);
    }
    return this;
  }
  clear() {
    this._map = new Map;
    this._idmap = new Map;
    return this;
  }
  remove(schema) {
    const meta = this._map.get(schema);
    if (meta && typeof meta === "object" && "id" in meta) {
      this._idmap.delete(meta.id);
    }
    this._map.delete(schema);
    return this;
  }
  get(schema) {
    const p = schema._zod.parent;
    if (p) {
      const pm = { ...this.get(p) ?? {} };
      delete pm.id;
      return { ...pm, ...this._map.get(schema) };
    }
    return this._map.get(schema);
  }
  has(schema) {
    return this._map.has(schema);
  }
}
function registry() {
  return new $ZodRegistry;
}
var globalRegistry = /* @__PURE__ */ registry();
// node_modules/zod/v4/core/api.js
function _string(Class, params) {
  return new Class({
    type: "string",
    ...normalizeParams(params)
  });
}
function _email(Class, params) {
  return new Class({
    type: "string",
    format: "email",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _guid(Class, params) {
  return new Class({
    type: "string",
    format: "guid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _uuid(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _uuidv4(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v4",
    ...normalizeParams(params)
  });
}
function _uuidv6(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v6",
    ...normalizeParams(params)
  });
}
function _uuidv7(Class, params) {
  return new Class({
    type: "string",
    format: "uuid",
    check: "string_format",
    abort: false,
    version: "v7",
    ...normalizeParams(params)
  });
}
function _url(Class, params) {
  return new Class({
    type: "string",
    format: "url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _emoji2(Class, params) {
  return new Class({
    type: "string",
    format: "emoji",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _nanoid(Class, params) {
  return new Class({
    type: "string",
    format: "nanoid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cuid(Class, params) {
  return new Class({
    type: "string",
    format: "cuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cuid2(Class, params) {
  return new Class({
    type: "string",
    format: "cuid2",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ulid(Class, params) {
  return new Class({
    type: "string",
    format: "ulid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _xid(Class, params) {
  return new Class({
    type: "string",
    format: "xid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ksuid(Class, params) {
  return new Class({
    type: "string",
    format: "ksuid",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ipv4(Class, params) {
  return new Class({
    type: "string",
    format: "ipv4",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _ipv6(Class, params) {
  return new Class({
    type: "string",
    format: "ipv6",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cidrv4(Class, params) {
  return new Class({
    type: "string",
    format: "cidrv4",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _cidrv6(Class, params) {
  return new Class({
    type: "string",
    format: "cidrv6",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _base64(Class, params) {
  return new Class({
    type: "string",
    format: "base64",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _base64url(Class, params) {
  return new Class({
    type: "string",
    format: "base64url",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _e164(Class, params) {
  return new Class({
    type: "string",
    format: "e164",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _jwt(Class, params) {
  return new Class({
    type: "string",
    format: "jwt",
    check: "string_format",
    abort: false,
    ...normalizeParams(params)
  });
}
function _isoDateTime(Class, params) {
  return new Class({
    type: "string",
    format: "datetime",
    check: "string_format",
    offset: false,
    local: false,
    precision: null,
    ...normalizeParams(params)
  });
}
function _isoDate(Class, params) {
  return new Class({
    type: "string",
    format: "date",
    check: "string_format",
    ...normalizeParams(params)
  });
}
function _isoTime(Class, params) {
  return new Class({
    type: "string",
    format: "time",
    check: "string_format",
    precision: null,
    ...normalizeParams(params)
  });
}
function _isoDuration(Class, params) {
  return new Class({
    type: "string",
    format: "duration",
    check: "string_format",
    ...normalizeParams(params)
  });
}
function _number(Class, params) {
  return new Class({
    type: "number",
    checks: [],
    ...normalizeParams(params)
  });
}
function _int(Class, params) {
  return new Class({
    type: "number",
    check: "number_format",
    abort: false,
    format: "safeint",
    ...normalizeParams(params)
  });
}
function _boolean(Class, params) {
  return new Class({
    type: "boolean",
    ...normalizeParams(params)
  });
}
function _null2(Class, params) {
  return new Class({
    type: "null",
    ...normalizeParams(params)
  });
}
function _unknown(Class) {
  return new Class({
    type: "unknown"
  });
}
function _never(Class, params) {
  return new Class({
    type: "never",
    ...normalizeParams(params)
  });
}
function _lt(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
function _lte(value, params) {
  return new $ZodCheckLessThan({
    check: "less_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
function _gt(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: false
  });
}
function _gte(value, params) {
  return new $ZodCheckGreaterThan({
    check: "greater_than",
    ...normalizeParams(params),
    value,
    inclusive: true
  });
}
function _multipleOf(value, params) {
  return new $ZodCheckMultipleOf({
    check: "multiple_of",
    ...normalizeParams(params),
    value
  });
}
function _maxLength(maximum, params) {
  const ch = new $ZodCheckMaxLength({
    check: "max_length",
    ...normalizeParams(params),
    maximum
  });
  return ch;
}
function _minLength(minimum, params) {
  return new $ZodCheckMinLength({
    check: "min_length",
    ...normalizeParams(params),
    minimum
  });
}
function _length(length, params) {
  return new $ZodCheckLengthEquals({
    check: "length_equals",
    ...normalizeParams(params),
    length
  });
}
function _regex(pattern, params) {
  return new $ZodCheckRegex({
    check: "string_format",
    format: "regex",
    ...normalizeParams(params),
    pattern
  });
}
function _lowercase(params) {
  return new $ZodCheckLowerCase({
    check: "string_format",
    format: "lowercase",
    ...normalizeParams(params)
  });
}
function _uppercase(params) {
  return new $ZodCheckUpperCase({
    check: "string_format",
    format: "uppercase",
    ...normalizeParams(params)
  });
}
function _includes(includes, params) {
  return new $ZodCheckIncludes({
    check: "string_format",
    format: "includes",
    ...normalizeParams(params),
    includes
  });
}
function _startsWith(prefix, params) {
  return new $ZodCheckStartsWith({
    check: "string_format",
    format: "starts_with",
    ...normalizeParams(params),
    prefix
  });
}
function _endsWith(suffix, params) {
  return new $ZodCheckEndsWith({
    check: "string_format",
    format: "ends_with",
    ...normalizeParams(params),
    suffix
  });
}
function _overwrite(tx) {
  return new $ZodCheckOverwrite({
    check: "overwrite",
    tx
  });
}
function _normalize(form) {
  return _overwrite((input) => input.normalize(form));
}
function _trim() {
  return _overwrite((input) => input.trim());
}
function _toLowerCase() {
  return _overwrite((input) => input.toLowerCase());
}
function _toUpperCase() {
  return _overwrite((input) => input.toUpperCase());
}
function _array(Class, element, params) {
  return new Class({
    type: "array",
    element,
    ...normalizeParams(params)
  });
}
function _custom(Class, fn, _params) {
  const norm = normalizeParams(_params);
  norm.abort ?? (norm.abort = true);
  const schema = new Class({
    type: "custom",
    check: "custom",
    fn,
    ...norm
  });
  return schema;
}
function _refine(Class, fn, _params) {
  const schema = new Class({
    type: "custom",
    check: "custom",
    fn,
    ...normalizeParams(_params)
  });
  return schema;
}
// node_modules/@modelcontextprotocol/sdk/dist/esm/server/zod-compat.js
function isZ4Schema(s) {
  const schema = s;
  return !!schema._zod;
}
function safeParse2(schema, data) {
  if (isZ4Schema(schema)) {
    const result = safeParse(schema, data);
    return result;
  }
  const v3Schema = schema;
  const result = v3Schema.safeParse(data);
  return result;
}
function getObjectShape(schema) {
  if (!schema)
    return;
  let rawShape;
  if (isZ4Schema(schema)) {
    const v4Schema = schema;
    rawShape = v4Schema._zod?.def?.shape;
  } else {
    const v3Schema = schema;
    rawShape = v3Schema.shape;
  }
  if (!rawShape)
    return;
  if (typeof rawShape === "function") {
    try {
      return rawShape();
    } catch {
      return;
    }
  }
  return rawShape;
}
function getLiteralValue(schema) {
  if (isZ4Schema(schema)) {
    const v4Schema = schema;
    const def = v4Schema._zod?.def;
    if (def) {
      if (def.value !== undefined)
        return def.value;
      if (Array.isArray(def.values) && def.values.length > 0) {
        return def.values[0];
      }
    }
  }
  const v3Schema = schema;
  const def = v3Schema._def;
  if (def) {
    if (def.value !== undefined)
      return def.value;
    if (Array.isArray(def.values) && def.values.length > 0) {
      return def.values[0];
    }
  }
  const directValue = schema.value;
  if (directValue !== undefined)
    return directValue;
  return;
}
// node_modules/zod/v4/classic/iso.js
var ZodISODateTime = /* @__PURE__ */ $constructor("ZodISODateTime", (inst, def) => {
  $ZodISODateTime.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function datetime2(params) {
  return _isoDateTime(ZodISODateTime, params);
}
var ZodISODate = /* @__PURE__ */ $constructor("ZodISODate", (inst, def) => {
  $ZodISODate.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function date2(params) {
  return _isoDate(ZodISODate, params);
}
var ZodISOTime = /* @__PURE__ */ $constructor("ZodISOTime", (inst, def) => {
  $ZodISOTime.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function time2(params) {
  return _isoTime(ZodISOTime, params);
}
var ZodISODuration = /* @__PURE__ */ $constructor("ZodISODuration", (inst, def) => {
  $ZodISODuration.init(inst, def);
  ZodStringFormat.init(inst, def);
});
function duration2(params) {
  return _isoDuration(ZodISODuration, params);
}

// node_modules/zod/v4/classic/errors.js
var initializer2 = (inst, issues) => {
  $ZodError.init(inst, issues);
  inst.name = "ZodError";
  Object.defineProperties(inst, {
    format: {
      value: (mapper) => formatError(inst, mapper)
    },
    flatten: {
      value: (mapper) => flattenError(inst, mapper)
    },
    addIssue: {
      value: (issue) => inst.issues.push(issue)
    },
    addIssues: {
      value: (issues) => inst.issues.push(...issues)
    },
    isEmpty: {
      get() {
        return inst.issues.length === 0;
      }
    }
  });
};
var ZodError = $constructor("ZodError", initializer2);
var ZodRealError = $constructor("ZodError", initializer2, {
  Parent: Error
});

// node_modules/zod/v4/classic/parse.js
var parse3 = /* @__PURE__ */ _parse(ZodRealError);
var parseAsync2 = /* @__PURE__ */ _parseAsync(ZodRealError);
var safeParse3 = /* @__PURE__ */ _safeParse(ZodRealError);
var safeParseAsync2 = /* @__PURE__ */ _safeParseAsync(ZodRealError);

// node_modules/zod/v4/classic/schemas.js
var ZodType = /* @__PURE__ */ $constructor("ZodType", (inst, def) => {
  $ZodType.init(inst, def);
  inst.def = def;
  Object.defineProperty(inst, "_def", { value: def });
  inst.check = (...checks) => {
    return inst.clone({
      ...def,
      checks: [
        ...def.checks ?? [],
        ...checks.map((ch) => typeof ch === "function" ? { _zod: { check: ch, def: { check: "custom" }, onattach: [] } } : ch)
      ]
    });
  };
  inst.clone = (def, params) => clone(inst, def, params);
  inst.brand = () => inst;
  inst.register = (reg, meta) => {
    reg.add(inst, meta);
    return inst;
  };
  inst.parse = (data, params) => parse3(inst, data, params, { callee: inst.parse });
  inst.safeParse = (data, params) => safeParse3(inst, data, params);
  inst.parseAsync = async (data, params) => parseAsync2(inst, data, params, { callee: inst.parseAsync });
  inst.safeParseAsync = async (data, params) => safeParseAsync2(inst, data, params);
  inst.spa = inst.safeParseAsync;
  inst.refine = (check, params) => inst.check(refine(check, params));
  inst.superRefine = (refinement) => inst.check(superRefine(refinement));
  inst.overwrite = (fn) => inst.check(_overwrite(fn));
  inst.optional = () => optional(inst);
  inst.nullable = () => nullable(inst);
  inst.nullish = () => optional(nullable(inst));
  inst.nonoptional = (params) => nonoptional(inst, params);
  inst.array = () => array(inst);
  inst.or = (arg) => union([inst, arg]);
  inst.and = (arg) => intersection(inst, arg);
  inst.transform = (tx) => pipe(inst, transform(tx));
  inst.default = (def) => _default(inst, def);
  inst.prefault = (def) => prefault(inst, def);
  inst.catch = (params) => _catch(inst, params);
  inst.pipe = (target) => pipe(inst, target);
  inst.readonly = () => readonly(inst);
  inst.describe = (description) => {
    const cl = inst.clone();
    globalRegistry.add(cl, { description });
    return cl;
  };
  Object.defineProperty(inst, "description", {
    get() {
      return globalRegistry.get(inst)?.description;
    },
    configurable: true
  });
  inst.meta = (...args) => {
    if (args.length === 0) {
      return globalRegistry.get(inst);
    }
    const cl = inst.clone();
    globalRegistry.add(cl, args[0]);
    return cl;
  };
  inst.isOptional = () => inst.safeParse(undefined).success;
  inst.isNullable = () => inst.safeParse(null).success;
  return inst;
});
var _ZodString = /* @__PURE__ */ $constructor("_ZodString", (inst, def) => {
  $ZodString.init(inst, def);
  ZodType.init(inst, def);
  const bag = inst._zod.bag;
  inst.format = bag.format ?? null;
  inst.minLength = bag.minimum ?? null;
  inst.maxLength = bag.maximum ?? null;
  inst.regex = (...args) => inst.check(_regex(...args));
  inst.includes = (...args) => inst.check(_includes(...args));
  inst.startsWith = (...args) => inst.check(_startsWith(...args));
  inst.endsWith = (...args) => inst.check(_endsWith(...args));
  inst.min = (...args) => inst.check(_minLength(...args));
  inst.max = (...args) => inst.check(_maxLength(...args));
  inst.length = (...args) => inst.check(_length(...args));
  inst.nonempty = (...args) => inst.check(_minLength(1, ...args));
  inst.lowercase = (params) => inst.check(_lowercase(params));
  inst.uppercase = (params) => inst.check(_uppercase(params));
  inst.trim = () => inst.check(_trim());
  inst.normalize = (...args) => inst.check(_normalize(...args));
  inst.toLowerCase = () => inst.check(_toLowerCase());
  inst.toUpperCase = () => inst.check(_toUpperCase());
});
var ZodString = /* @__PURE__ */ $constructor("ZodString", (inst, def) => {
  $ZodString.init(inst, def);
  _ZodString.init(inst, def);
  inst.email = (params) => inst.check(_email(ZodEmail, params));
  inst.url = (params) => inst.check(_url(ZodURL, params));
  inst.jwt = (params) => inst.check(_jwt(ZodJWT, params));
  inst.emoji = (params) => inst.check(_emoji2(ZodEmoji, params));
  inst.guid = (params) => inst.check(_guid(ZodGUID, params));
  inst.uuid = (params) => inst.check(_uuid(ZodUUID, params));
  inst.uuidv4 = (params) => inst.check(_uuidv4(ZodUUID, params));
  inst.uuidv6 = (params) => inst.check(_uuidv6(ZodUUID, params));
  inst.uuidv7 = (params) => inst.check(_uuidv7(ZodUUID, params));
  inst.nanoid = (params) => inst.check(_nanoid(ZodNanoID, params));
  inst.guid = (params) => inst.check(_guid(ZodGUID, params));
  inst.cuid = (params) => inst.check(_cuid(ZodCUID, params));
  inst.cuid2 = (params) => inst.check(_cuid2(ZodCUID2, params));
  inst.ulid = (params) => inst.check(_ulid(ZodULID, params));
  inst.base64 = (params) => inst.check(_base64(ZodBase64, params));
  inst.base64url = (params) => inst.check(_base64url(ZodBase64URL, params));
  inst.xid = (params) => inst.check(_xid(ZodXID, params));
  inst.ksuid = (params) => inst.check(_ksuid(ZodKSUID, params));
  inst.ipv4 = (params) => inst.check(_ipv4(ZodIPv4, params));
  inst.ipv6 = (params) => inst.check(_ipv6(ZodIPv6, params));
  inst.cidrv4 = (params) => inst.check(_cidrv4(ZodCIDRv4, params));
  inst.cidrv6 = (params) => inst.check(_cidrv6(ZodCIDRv6, params));
  inst.e164 = (params) => inst.check(_e164(ZodE164, params));
  inst.datetime = (params) => inst.check(datetime2(params));
  inst.date = (params) => inst.check(date2(params));
  inst.time = (params) => inst.check(time2(params));
  inst.duration = (params) => inst.check(duration2(params));
});
function string2(params) {
  return _string(ZodString, params);
}
var ZodStringFormat = /* @__PURE__ */ $constructor("ZodStringFormat", (inst, def) => {
  $ZodStringFormat.init(inst, def);
  _ZodString.init(inst, def);
});
var ZodEmail = /* @__PURE__ */ $constructor("ZodEmail", (inst, def) => {
  $ZodEmail.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodGUID = /* @__PURE__ */ $constructor("ZodGUID", (inst, def) => {
  $ZodGUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodUUID = /* @__PURE__ */ $constructor("ZodUUID", (inst, def) => {
  $ZodUUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodURL = /* @__PURE__ */ $constructor("ZodURL", (inst, def) => {
  $ZodURL.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodEmoji = /* @__PURE__ */ $constructor("ZodEmoji", (inst, def) => {
  $ZodEmoji.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodNanoID = /* @__PURE__ */ $constructor("ZodNanoID", (inst, def) => {
  $ZodNanoID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCUID = /* @__PURE__ */ $constructor("ZodCUID", (inst, def) => {
  $ZodCUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCUID2 = /* @__PURE__ */ $constructor("ZodCUID2", (inst, def) => {
  $ZodCUID2.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodULID = /* @__PURE__ */ $constructor("ZodULID", (inst, def) => {
  $ZodULID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodXID = /* @__PURE__ */ $constructor("ZodXID", (inst, def) => {
  $ZodXID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodKSUID = /* @__PURE__ */ $constructor("ZodKSUID", (inst, def) => {
  $ZodKSUID.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodIPv4 = /* @__PURE__ */ $constructor("ZodIPv4", (inst, def) => {
  $ZodIPv4.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodIPv6 = /* @__PURE__ */ $constructor("ZodIPv6", (inst, def) => {
  $ZodIPv6.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCIDRv4 = /* @__PURE__ */ $constructor("ZodCIDRv4", (inst, def) => {
  $ZodCIDRv4.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodCIDRv6 = /* @__PURE__ */ $constructor("ZodCIDRv6", (inst, def) => {
  $ZodCIDRv6.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodBase64 = /* @__PURE__ */ $constructor("ZodBase64", (inst, def) => {
  $ZodBase64.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodBase64URL = /* @__PURE__ */ $constructor("ZodBase64URL", (inst, def) => {
  $ZodBase64URL.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodE164 = /* @__PURE__ */ $constructor("ZodE164", (inst, def) => {
  $ZodE164.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodJWT = /* @__PURE__ */ $constructor("ZodJWT", (inst, def) => {
  $ZodJWT.init(inst, def);
  ZodStringFormat.init(inst, def);
});
var ZodNumber = /* @__PURE__ */ $constructor("ZodNumber", (inst, def) => {
  $ZodNumber.init(inst, def);
  ZodType.init(inst, def);
  inst.gt = (value, params) => inst.check(_gt(value, params));
  inst.gte = (value, params) => inst.check(_gte(value, params));
  inst.min = (value, params) => inst.check(_gte(value, params));
  inst.lt = (value, params) => inst.check(_lt(value, params));
  inst.lte = (value, params) => inst.check(_lte(value, params));
  inst.max = (value, params) => inst.check(_lte(value, params));
  inst.int = (params) => inst.check(int(params));
  inst.safe = (params) => inst.check(int(params));
  inst.positive = (params) => inst.check(_gt(0, params));
  inst.nonnegative = (params) => inst.check(_gte(0, params));
  inst.negative = (params) => inst.check(_lt(0, params));
  inst.nonpositive = (params) => inst.check(_lte(0, params));
  inst.multipleOf = (value, params) => inst.check(_multipleOf(value, params));
  inst.step = (value, params) => inst.check(_multipleOf(value, params));
  inst.finite = () => inst;
  const bag = inst._zod.bag;
  inst.minValue = Math.max(bag.minimum ?? Number.NEGATIVE_INFINITY, bag.exclusiveMinimum ?? Number.NEGATIVE_INFINITY) ?? null;
  inst.maxValue = Math.min(bag.maximum ?? Number.POSITIVE_INFINITY, bag.exclusiveMaximum ?? Number.POSITIVE_INFINITY) ?? null;
  inst.isInt = (bag.format ?? "").includes("int") || Number.isSafeInteger(bag.multipleOf ?? 0.5);
  inst.isFinite = true;
  inst.format = bag.format ?? null;
});
function number2(params) {
  return _number(ZodNumber, params);
}
var ZodNumberFormat = /* @__PURE__ */ $constructor("ZodNumberFormat", (inst, def) => {
  $ZodNumberFormat.init(inst, def);
  ZodNumber.init(inst, def);
});
function int(params) {
  return _int(ZodNumberFormat, params);
}
var ZodBoolean = /* @__PURE__ */ $constructor("ZodBoolean", (inst, def) => {
  $ZodBoolean.init(inst, def);
  ZodType.init(inst, def);
});
function boolean2(params) {
  return _boolean(ZodBoolean, params);
}
var ZodNull = /* @__PURE__ */ $constructor("ZodNull", (inst, def) => {
  $ZodNull.init(inst, def);
  ZodType.init(inst, def);
});
function _null3(params) {
  return _null2(ZodNull, params);
}
var ZodUnknown = /* @__PURE__ */ $constructor("ZodUnknown", (inst, def) => {
  $ZodUnknown.init(inst, def);
  ZodType.init(inst, def);
});
function unknown() {
  return _unknown(ZodUnknown);
}
var ZodNever = /* @__PURE__ */ $constructor("ZodNever", (inst, def) => {
  $ZodNever.init(inst, def);
  ZodType.init(inst, def);
});
function never(params) {
  return _never(ZodNever, params);
}
var ZodArray = /* @__PURE__ */ $constructor("ZodArray", (inst, def) => {
  $ZodArray.init(inst, def);
  ZodType.init(inst, def);
  inst.element = def.element;
  inst.min = (minLength, params) => inst.check(_minLength(minLength, params));
  inst.nonempty = (params) => inst.check(_minLength(1, params));
  inst.max = (maxLength, params) => inst.check(_maxLength(maxLength, params));
  inst.length = (len, params) => inst.check(_length(len, params));
  inst.unwrap = () => inst.element;
});
function array(element, params) {
  return _array(ZodArray, element, params);
}
var ZodObject = /* @__PURE__ */ $constructor("ZodObject", (inst, def) => {
  $ZodObject.init(inst, def);
  ZodType.init(inst, def);
  defineLazy(inst, "shape", () => def.shape);
  inst.keyof = () => _enum(Object.keys(inst._zod.def.shape));
  inst.catchall = (catchall) => inst.clone({ ...inst._zod.def, catchall });
  inst.passthrough = () => inst.clone({ ...inst._zod.def, catchall: unknown() });
  inst.loose = () => inst.clone({ ...inst._zod.def, catchall: unknown() });
  inst.strict = () => inst.clone({ ...inst._zod.def, catchall: never() });
  inst.strip = () => inst.clone({ ...inst._zod.def, catchall: undefined });
  inst.extend = (incoming) => {
    return extend(inst, incoming);
  };
  inst.merge = (other) => merge(inst, other);
  inst.pick = (mask) => pick(inst, mask);
  inst.omit = (mask) => omit(inst, mask);
  inst.partial = (...args) => partial(ZodOptional, inst, args[0]);
  inst.required = (...args) => required(ZodNonOptional, inst, args[0]);
});
function object(shape, params) {
  const def = {
    type: "object",
    get shape() {
      assignProp(this, "shape", { ...shape });
      return this.shape;
    },
    ...normalizeParams(params)
  };
  return new ZodObject(def);
}
function looseObject(shape, params) {
  return new ZodObject({
    type: "object",
    get shape() {
      assignProp(this, "shape", { ...shape });
      return this.shape;
    },
    catchall: unknown(),
    ...normalizeParams(params)
  });
}
var ZodUnion = /* @__PURE__ */ $constructor("ZodUnion", (inst, def) => {
  $ZodUnion.init(inst, def);
  ZodType.init(inst, def);
  inst.options = def.options;
});
function union(options, params) {
  return new ZodUnion({
    type: "union",
    options,
    ...normalizeParams(params)
  });
}
var ZodDiscriminatedUnion = /* @__PURE__ */ $constructor("ZodDiscriminatedUnion", (inst, def) => {
  ZodUnion.init(inst, def);
  $ZodDiscriminatedUnion.init(inst, def);
});
function discriminatedUnion(discriminator, options, params) {
  return new ZodDiscriminatedUnion({
    type: "union",
    options,
    discriminator,
    ...normalizeParams(params)
  });
}
var ZodIntersection = /* @__PURE__ */ $constructor("ZodIntersection", (inst, def) => {
  $ZodIntersection.init(inst, def);
  ZodType.init(inst, def);
});
function intersection(left, right) {
  return new ZodIntersection({
    type: "intersection",
    left,
    right
  });
}
var ZodRecord = /* @__PURE__ */ $constructor("ZodRecord", (inst, def) => {
  $ZodRecord.init(inst, def);
  ZodType.init(inst, def);
  inst.keyType = def.keyType;
  inst.valueType = def.valueType;
});
function record(keyType, valueType, params) {
  return new ZodRecord({
    type: "record",
    keyType,
    valueType,
    ...normalizeParams(params)
  });
}
var ZodEnum = /* @__PURE__ */ $constructor("ZodEnum", (inst, def) => {
  $ZodEnum.init(inst, def);
  ZodType.init(inst, def);
  inst.enum = def.entries;
  inst.options = Object.values(def.entries);
  const keys = new Set(Object.keys(def.entries));
  inst.extract = (values, params) => {
    const newEntries = {};
    for (const value of values) {
      if (keys.has(value)) {
        newEntries[value] = def.entries[value];
      } else
        throw new Error(`Key ${value} not found in enum`);
    }
    return new ZodEnum({
      ...def,
      checks: [],
      ...normalizeParams(params),
      entries: newEntries
    });
  };
  inst.exclude = (values, params) => {
    const newEntries = { ...def.entries };
    for (const value of values) {
      if (keys.has(value)) {
        delete newEntries[value];
      } else
        throw new Error(`Key ${value} not found in enum`);
    }
    return new ZodEnum({
      ...def,
      checks: [],
      ...normalizeParams(params),
      entries: newEntries
    });
  };
});
function _enum(values, params) {
  const entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
  return new ZodEnum({
    type: "enum",
    entries,
    ...normalizeParams(params)
  });
}
var ZodLiteral = /* @__PURE__ */ $constructor("ZodLiteral", (inst, def) => {
  $ZodLiteral.init(inst, def);
  ZodType.init(inst, def);
  inst.values = new Set(def.values);
  Object.defineProperty(inst, "value", {
    get() {
      if (def.values.length > 1) {
        throw new Error("This schema contains multiple valid literal values. Use `.values` instead.");
      }
      return def.values[0];
    }
  });
});
function literal(value, params) {
  return new ZodLiteral({
    type: "literal",
    values: Array.isArray(value) ? value : [value],
    ...normalizeParams(params)
  });
}
var ZodTransform = /* @__PURE__ */ $constructor("ZodTransform", (inst, def) => {
  $ZodTransform.init(inst, def);
  ZodType.init(inst, def);
  inst._zod.parse = (payload, _ctx) => {
    payload.addIssue = (issue2) => {
      if (typeof issue2 === "string") {
        payload.issues.push(issue(issue2, payload.value, def));
      } else {
        const _issue = issue2;
        if (_issue.fatal)
          _issue.continue = false;
        _issue.code ?? (_issue.code = "custom");
        _issue.input ?? (_issue.input = payload.value);
        _issue.inst ?? (_issue.inst = inst);
        _issue.continue ?? (_issue.continue = true);
        payload.issues.push(issue(_issue));
      }
    };
    const output = def.transform(payload.value, payload);
    if (output instanceof Promise) {
      return output.then((output) => {
        payload.value = output;
        return payload;
      });
    }
    payload.value = output;
    return payload;
  };
});
function transform(fn) {
  return new ZodTransform({
    type: "transform",
    transform: fn
  });
}
var ZodOptional = /* @__PURE__ */ $constructor("ZodOptional", (inst, def) => {
  $ZodOptional.init(inst, def);
  ZodType.init(inst, def);
  inst.unwrap = () => inst._zod.def.innerType;
});
function optional(innerType) {
  return new ZodOptional({
    type: "optional",
    innerType
  });
}
var ZodNullable = /* @__PURE__ */ $constructor("ZodNullable", (inst, def) => {
  $ZodNullable.init(inst, def);
  ZodType.init(inst, def);
  inst.unwrap = () => inst._zod.def.innerType;
});
function nullable(innerType) {
  return new ZodNullable({
    type: "nullable",
    innerType
  });
}
var ZodDefault = /* @__PURE__ */ $constructor("ZodDefault", (inst, def) => {
  $ZodDefault.init(inst, def);
  ZodType.init(inst, def);
  inst.unwrap = () => inst._zod.def.innerType;
  inst.removeDefault = inst.unwrap;
});
function _default(innerType, defaultValue) {
  return new ZodDefault({
    type: "default",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : defaultValue;
    }
  });
}
var ZodPrefault = /* @__PURE__ */ $constructor("ZodPrefault", (inst, def) => {
  $ZodPrefault.init(inst, def);
  ZodType.init(inst, def);
  inst.unwrap = () => inst._zod.def.innerType;
});
function prefault(innerType, defaultValue) {
  return new ZodPrefault({
    type: "prefault",
    innerType,
    get defaultValue() {
      return typeof defaultValue === "function" ? defaultValue() : defaultValue;
    }
  });
}
var ZodNonOptional = /* @__PURE__ */ $constructor("ZodNonOptional", (inst, def) => {
  $ZodNonOptional.init(inst, def);
  ZodType.init(inst, def);
  inst.unwrap = () => inst._zod.def.innerType;
});
function nonoptional(innerType, params) {
  return new ZodNonOptional({
    type: "nonoptional",
    innerType,
    ...normalizeParams(params)
  });
}
var ZodCatch = /* @__PURE__ */ $constructor("ZodCatch", (inst, def) => {
  $ZodCatch.init(inst, def);
  ZodType.init(inst, def);
  inst.unwrap = () => inst._zod.def.innerType;
  inst.removeCatch = inst.unwrap;
});
function _catch(innerType, catchValue) {
  return new ZodCatch({
    type: "catch",
    innerType,
    catchValue: typeof catchValue === "function" ? catchValue : () => catchValue
  });
}
var ZodPipe = /* @__PURE__ */ $constructor("ZodPipe", (inst, def) => {
  $ZodPipe.init(inst, def);
  ZodType.init(inst, def);
  inst.in = def.in;
  inst.out = def.out;
});
function pipe(in_, out) {
  return new ZodPipe({
    type: "pipe",
    in: in_,
    out
  });
}
var ZodReadonly = /* @__PURE__ */ $constructor("ZodReadonly", (inst, def) => {
  $ZodReadonly.init(inst, def);
  ZodType.init(inst, def);
});
function readonly(innerType) {
  return new ZodReadonly({
    type: "readonly",
    innerType
  });
}
var ZodCustom = /* @__PURE__ */ $constructor("ZodCustom", (inst, def) => {
  $ZodCustom.init(inst, def);
  ZodType.init(inst, def);
});
function check(fn) {
  const ch = new $ZodCheck({
    check: "custom"
  });
  ch._zod.check = fn;
  return ch;
}
function custom(fn, _params) {
  return _custom(ZodCustom, fn ?? (() => true), _params);
}
function refine(fn, _params = {}) {
  return _refine(ZodCustom, fn, _params);
}
function superRefine(fn) {
  const ch = check((payload) => {
    payload.addIssue = (issue2) => {
      if (typeof issue2 === "string") {
        payload.issues.push(issue(issue2, payload.value, ch._zod.def));
      } else {
        const _issue = issue2;
        if (_issue.fatal)
          _issue.continue = false;
        _issue.code ?? (_issue.code = "custom");
        _issue.input ?? (_issue.input = payload.value);
        _issue.inst ?? (_issue.inst = ch);
        _issue.continue ?? (_issue.continue = !ch._zod.def.abort);
        payload.issues.push(issue(_issue));
      }
    };
    return fn(payload.value, payload);
  });
  return ch;
}
function preprocess(fn, schema) {
  return pipe(transform(fn), schema);
}
// node_modules/zod/v4/classic/external.js
config(en_default());

// node_modules/@modelcontextprotocol/sdk/dist/esm/types.js
var LATEST_PROTOCOL_VERSION = "2025-11-25";
var SUPPORTED_PROTOCOL_VERSIONS = [LATEST_PROTOCOL_VERSION, "2025-06-18", "2025-03-26", "2024-11-05", "2024-10-07"];
var RELATED_TASK_META_KEY = "io.modelcontextprotocol/related-task";
var JSONRPC_VERSION = "2.0";
var AssertObjectSchema = custom((v) => v !== null && (typeof v === "object" || typeof v === "function"));
var ProgressTokenSchema = union([string2(), number2().int()]);
var CursorSchema = string2();
var TaskCreationParamsSchema = looseObject({
  ttl: number2().optional(),
  pollInterval: number2().optional()
});
var TaskMetadataSchema = object({
  ttl: number2().optional()
});
var RelatedTaskMetadataSchema = object({
  taskId: string2()
});
var RequestMetaSchema = looseObject({
  progressToken: ProgressTokenSchema.optional(),
  [RELATED_TASK_META_KEY]: RelatedTaskMetadataSchema.optional()
});
var BaseRequestParamsSchema = object({
  _meta: RequestMetaSchema.optional()
});
var TaskAugmentedRequestParamsSchema = BaseRequestParamsSchema.extend({
  task: TaskMetadataSchema.optional()
});
var isTaskAugmentedRequestParams = (value) => TaskAugmentedRequestParamsSchema.safeParse(value).success;
var RequestSchema = object({
  method: string2(),
  params: BaseRequestParamsSchema.loose().optional()
});
var NotificationsParamsSchema = object({
  _meta: RequestMetaSchema.optional()
});
var NotificationSchema = object({
  method: string2(),
  params: NotificationsParamsSchema.loose().optional()
});
var ResultSchema = looseObject({
  _meta: RequestMetaSchema.optional()
});
var RequestIdSchema = union([string2(), number2().int()]);
var JSONRPCRequestSchema = object({
  jsonrpc: literal(JSONRPC_VERSION),
  id: RequestIdSchema,
  ...RequestSchema.shape
}).strict();
var isJSONRPCRequest = (value) => JSONRPCRequestSchema.safeParse(value).success;
var JSONRPCNotificationSchema = object({
  jsonrpc: literal(JSONRPC_VERSION),
  ...NotificationSchema.shape
}).strict();
var isJSONRPCNotification = (value) => JSONRPCNotificationSchema.safeParse(value).success;
var JSONRPCResultResponseSchema = object({
  jsonrpc: literal(JSONRPC_VERSION),
  id: RequestIdSchema,
  result: ResultSchema
}).strict();
var isJSONRPCResultResponse = (value) => JSONRPCResultResponseSchema.safeParse(value).success;
var ErrorCode;
(function(ErrorCode) {
  ErrorCode[ErrorCode["ConnectionClosed"] = -32000] = "ConnectionClosed";
  ErrorCode[ErrorCode["RequestTimeout"] = -32001] = "RequestTimeout";
  ErrorCode[ErrorCode["ParseError"] = -32700] = "ParseError";
  ErrorCode[ErrorCode["InvalidRequest"] = -32600] = "InvalidRequest";
  ErrorCode[ErrorCode["MethodNotFound"] = -32601] = "MethodNotFound";
  ErrorCode[ErrorCode["InvalidParams"] = -32602] = "InvalidParams";
  ErrorCode[ErrorCode["InternalError"] = -32603] = "InternalError";
  ErrorCode[ErrorCode["UrlElicitationRequired"] = -32042] = "UrlElicitationRequired";
})(ErrorCode || (ErrorCode = {}));
var JSONRPCErrorResponseSchema = object({
  jsonrpc: literal(JSONRPC_VERSION),
  id: RequestIdSchema.optional(),
  error: object({
    code: number2().int(),
    message: string2(),
    data: unknown().optional()
  })
}).strict();
var isJSONRPCErrorResponse = (value) => JSONRPCErrorResponseSchema.safeParse(value).success;
var JSONRPCMessageSchema = union([
  JSONRPCRequestSchema,
  JSONRPCNotificationSchema,
  JSONRPCResultResponseSchema,
  JSONRPCErrorResponseSchema
]);
var JSONRPCResponseSchema = union([JSONRPCResultResponseSchema, JSONRPCErrorResponseSchema]);
var EmptyResultSchema = ResultSchema.strict();
var CancelledNotificationParamsSchema = NotificationsParamsSchema.extend({
  requestId: RequestIdSchema.optional(),
  reason: string2().optional()
});
var CancelledNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/cancelled"),
  params: CancelledNotificationParamsSchema
});
var IconSchema = object({
  src: string2(),
  mimeType: string2().optional(),
  sizes: array(string2()).optional(),
  theme: _enum(["light", "dark"]).optional()
});
var IconsSchema = object({
  icons: array(IconSchema).optional()
});
var BaseMetadataSchema = object({
  name: string2(),
  title: string2().optional()
});
var ImplementationSchema = BaseMetadataSchema.extend({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  version: string2(),
  websiteUrl: string2().optional(),
  description: string2().optional()
});
var FormElicitationCapabilitySchema = intersection(object({
  applyDefaults: boolean2().optional()
}), record(string2(), unknown()));
var ElicitationCapabilitySchema = preprocess((value) => {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    if (Object.keys(value).length === 0) {
      return { form: {} };
    }
  }
  return value;
}, intersection(object({
  form: FormElicitationCapabilitySchema.optional(),
  url: AssertObjectSchema.optional()
}), record(string2(), unknown()).optional()));
var ClientTasksCapabilitySchema = looseObject({
  list: AssertObjectSchema.optional(),
  cancel: AssertObjectSchema.optional(),
  requests: looseObject({
    sampling: looseObject({
      createMessage: AssertObjectSchema.optional()
    }).optional(),
    elicitation: looseObject({
      create: AssertObjectSchema.optional()
    }).optional()
  }).optional()
});
var ServerTasksCapabilitySchema = looseObject({
  list: AssertObjectSchema.optional(),
  cancel: AssertObjectSchema.optional(),
  requests: looseObject({
    tools: looseObject({
      call: AssertObjectSchema.optional()
    }).optional()
  }).optional()
});
var ClientCapabilitiesSchema = object({
  experimental: record(string2(), AssertObjectSchema).optional(),
  sampling: object({
    context: AssertObjectSchema.optional(),
    tools: AssertObjectSchema.optional()
  }).optional(),
  elicitation: ElicitationCapabilitySchema.optional(),
  roots: object({
    listChanged: boolean2().optional()
  }).optional(),
  tasks: ClientTasksCapabilitySchema.optional(),
  extensions: record(string2(), AssertObjectSchema).optional()
});
var InitializeRequestParamsSchema = BaseRequestParamsSchema.extend({
  protocolVersion: string2(),
  capabilities: ClientCapabilitiesSchema,
  clientInfo: ImplementationSchema
});
var InitializeRequestSchema = RequestSchema.extend({
  method: literal("initialize"),
  params: InitializeRequestParamsSchema
});
var ServerCapabilitiesSchema = object({
  experimental: record(string2(), AssertObjectSchema).optional(),
  logging: AssertObjectSchema.optional(),
  completions: AssertObjectSchema.optional(),
  prompts: object({
    listChanged: boolean2().optional()
  }).optional(),
  resources: object({
    subscribe: boolean2().optional(),
    listChanged: boolean2().optional()
  }).optional(),
  tools: object({
    listChanged: boolean2().optional()
  }).optional(),
  tasks: ServerTasksCapabilitySchema.optional(),
  extensions: record(string2(), AssertObjectSchema).optional()
});
var InitializeResultSchema = ResultSchema.extend({
  protocolVersion: string2(),
  capabilities: ServerCapabilitiesSchema,
  serverInfo: ImplementationSchema,
  instructions: string2().optional()
});
var InitializedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/initialized"),
  params: NotificationsParamsSchema.optional()
});
var PingRequestSchema = RequestSchema.extend({
  method: literal("ping"),
  params: BaseRequestParamsSchema.optional()
});
var ProgressSchema = object({
  progress: number2(),
  total: optional(number2()),
  message: optional(string2())
});
var ProgressNotificationParamsSchema = object({
  ...NotificationsParamsSchema.shape,
  ...ProgressSchema.shape,
  progressToken: ProgressTokenSchema
});
var ProgressNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/progress"),
  params: ProgressNotificationParamsSchema
});
var PaginatedRequestParamsSchema = BaseRequestParamsSchema.extend({
  cursor: CursorSchema.optional()
});
var PaginatedRequestSchema = RequestSchema.extend({
  params: PaginatedRequestParamsSchema.optional()
});
var PaginatedResultSchema = ResultSchema.extend({
  nextCursor: CursorSchema.optional()
});
var TaskStatusSchema = _enum(["working", "input_required", "completed", "failed", "cancelled"]);
var TaskSchema = object({
  taskId: string2(),
  status: TaskStatusSchema,
  ttl: union([number2(), _null3()]),
  createdAt: string2(),
  lastUpdatedAt: string2(),
  pollInterval: optional(number2()),
  statusMessage: optional(string2())
});
var CreateTaskResultSchema = ResultSchema.extend({
  task: TaskSchema
});
var TaskStatusNotificationParamsSchema = NotificationsParamsSchema.merge(TaskSchema);
var TaskStatusNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/tasks/status"),
  params: TaskStatusNotificationParamsSchema
});
var GetTaskRequestSchema = RequestSchema.extend({
  method: literal("tasks/get"),
  params: BaseRequestParamsSchema.extend({
    taskId: string2()
  })
});
var GetTaskResultSchema = ResultSchema.merge(TaskSchema);
var GetTaskPayloadRequestSchema = RequestSchema.extend({
  method: literal("tasks/result"),
  params: BaseRequestParamsSchema.extend({
    taskId: string2()
  })
});
var GetTaskPayloadResultSchema = ResultSchema.loose();
var ListTasksRequestSchema = PaginatedRequestSchema.extend({
  method: literal("tasks/list")
});
var ListTasksResultSchema = PaginatedResultSchema.extend({
  tasks: array(TaskSchema)
});
var CancelTaskRequestSchema = RequestSchema.extend({
  method: literal("tasks/cancel"),
  params: BaseRequestParamsSchema.extend({
    taskId: string2()
  })
});
var CancelTaskResultSchema = ResultSchema.merge(TaskSchema);
var ResourceContentsSchema = object({
  uri: string2(),
  mimeType: optional(string2()),
  _meta: record(string2(), unknown()).optional()
});
var TextResourceContentsSchema = ResourceContentsSchema.extend({
  text: string2()
});
var Base64Schema = string2().refine((val) => {
  try {
    atob(val);
    return true;
  } catch {
    return false;
  }
}, { message: "Invalid Base64 string" });
var BlobResourceContentsSchema = ResourceContentsSchema.extend({
  blob: Base64Schema
});
var RoleSchema = _enum(["user", "assistant"]);
var AnnotationsSchema = object({
  audience: array(RoleSchema).optional(),
  priority: number2().min(0).max(1).optional(),
  lastModified: datetime2({ offset: true }).optional()
});
var ResourceSchema = object({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  uri: string2(),
  description: optional(string2()),
  mimeType: optional(string2()),
  size: optional(number2()),
  annotations: AnnotationsSchema.optional(),
  _meta: optional(looseObject({}))
});
var ResourceTemplateSchema = object({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  uriTemplate: string2(),
  description: optional(string2()),
  mimeType: optional(string2()),
  annotations: AnnotationsSchema.optional(),
  _meta: optional(looseObject({}))
});
var ListResourcesRequestSchema = PaginatedRequestSchema.extend({
  method: literal("resources/list")
});
var ListResourcesResultSchema = PaginatedResultSchema.extend({
  resources: array(ResourceSchema)
});
var ListResourceTemplatesRequestSchema = PaginatedRequestSchema.extend({
  method: literal("resources/templates/list")
});
var ListResourceTemplatesResultSchema = PaginatedResultSchema.extend({
  resourceTemplates: array(ResourceTemplateSchema)
});
var ResourceRequestParamsSchema = BaseRequestParamsSchema.extend({
  uri: string2()
});
var ReadResourceRequestParamsSchema = ResourceRequestParamsSchema;
var ReadResourceRequestSchema = RequestSchema.extend({
  method: literal("resources/read"),
  params: ReadResourceRequestParamsSchema
});
var ReadResourceResultSchema = ResultSchema.extend({
  contents: array(union([TextResourceContentsSchema, BlobResourceContentsSchema]))
});
var ResourceListChangedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/resources/list_changed"),
  params: NotificationsParamsSchema.optional()
});
var SubscribeRequestParamsSchema = ResourceRequestParamsSchema;
var SubscribeRequestSchema = RequestSchema.extend({
  method: literal("resources/subscribe"),
  params: SubscribeRequestParamsSchema
});
var UnsubscribeRequestParamsSchema = ResourceRequestParamsSchema;
var UnsubscribeRequestSchema = RequestSchema.extend({
  method: literal("resources/unsubscribe"),
  params: UnsubscribeRequestParamsSchema
});
var ResourceUpdatedNotificationParamsSchema = NotificationsParamsSchema.extend({
  uri: string2()
});
var ResourceUpdatedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/resources/updated"),
  params: ResourceUpdatedNotificationParamsSchema
});
var PromptArgumentSchema = object({
  name: string2(),
  description: optional(string2()),
  required: optional(boolean2())
});
var PromptSchema = object({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  description: optional(string2()),
  arguments: optional(array(PromptArgumentSchema)),
  _meta: optional(looseObject({}))
});
var ListPromptsRequestSchema = PaginatedRequestSchema.extend({
  method: literal("prompts/list")
});
var ListPromptsResultSchema = PaginatedResultSchema.extend({
  prompts: array(PromptSchema)
});
var GetPromptRequestParamsSchema = BaseRequestParamsSchema.extend({
  name: string2(),
  arguments: record(string2(), string2()).optional()
});
var GetPromptRequestSchema = RequestSchema.extend({
  method: literal("prompts/get"),
  params: GetPromptRequestParamsSchema
});
var TextContentSchema = object({
  type: literal("text"),
  text: string2(),
  annotations: AnnotationsSchema.optional(),
  _meta: record(string2(), unknown()).optional()
});
var ImageContentSchema = object({
  type: literal("image"),
  data: Base64Schema,
  mimeType: string2(),
  annotations: AnnotationsSchema.optional(),
  _meta: record(string2(), unknown()).optional()
});
var AudioContentSchema = object({
  type: literal("audio"),
  data: Base64Schema,
  mimeType: string2(),
  annotations: AnnotationsSchema.optional(),
  _meta: record(string2(), unknown()).optional()
});
var ToolUseContentSchema = object({
  type: literal("tool_use"),
  name: string2(),
  id: string2(),
  input: record(string2(), unknown()),
  _meta: record(string2(), unknown()).optional()
});
var EmbeddedResourceSchema = object({
  type: literal("resource"),
  resource: union([TextResourceContentsSchema, BlobResourceContentsSchema]),
  annotations: AnnotationsSchema.optional(),
  _meta: record(string2(), unknown()).optional()
});
var ResourceLinkSchema = ResourceSchema.extend({
  type: literal("resource_link")
});
var ContentBlockSchema = union([
  TextContentSchema,
  ImageContentSchema,
  AudioContentSchema,
  ResourceLinkSchema,
  EmbeddedResourceSchema
]);
var PromptMessageSchema = object({
  role: RoleSchema,
  content: ContentBlockSchema
});
var GetPromptResultSchema = ResultSchema.extend({
  description: string2().optional(),
  messages: array(PromptMessageSchema)
});
var PromptListChangedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/prompts/list_changed"),
  params: NotificationsParamsSchema.optional()
});
var ToolAnnotationsSchema = object({
  title: string2().optional(),
  readOnlyHint: boolean2().optional(),
  destructiveHint: boolean2().optional(),
  idempotentHint: boolean2().optional(),
  openWorldHint: boolean2().optional()
});
var ToolExecutionSchema = object({
  taskSupport: _enum(["required", "optional", "forbidden"]).optional()
});
var ToolSchema = object({
  ...BaseMetadataSchema.shape,
  ...IconsSchema.shape,
  description: string2().optional(),
  inputSchema: object({
    type: literal("object"),
    properties: record(string2(), AssertObjectSchema).optional(),
    required: array(string2()).optional()
  }).catchall(unknown()),
  outputSchema: object({
    type: literal("object"),
    properties: record(string2(), AssertObjectSchema).optional(),
    required: array(string2()).optional()
  }).catchall(unknown()).optional(),
  annotations: ToolAnnotationsSchema.optional(),
  execution: ToolExecutionSchema.optional(),
  _meta: record(string2(), unknown()).optional()
});
var ListToolsRequestSchema = PaginatedRequestSchema.extend({
  method: literal("tools/list")
});
var ListToolsResultSchema = PaginatedResultSchema.extend({
  tools: array(ToolSchema)
});
var CallToolResultSchema = ResultSchema.extend({
  content: array(ContentBlockSchema).default([]),
  structuredContent: record(string2(), unknown()).optional(),
  isError: boolean2().optional()
});
var CompatibilityCallToolResultSchema = CallToolResultSchema.or(ResultSchema.extend({
  toolResult: unknown()
}));
var CallToolRequestParamsSchema = TaskAugmentedRequestParamsSchema.extend({
  name: string2(),
  arguments: record(string2(), unknown()).optional()
});
var CallToolRequestSchema = RequestSchema.extend({
  method: literal("tools/call"),
  params: CallToolRequestParamsSchema
});
var ToolListChangedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/tools/list_changed"),
  params: NotificationsParamsSchema.optional()
});
var ListChangedOptionsBaseSchema = object({
  autoRefresh: boolean2().default(true),
  debounceMs: number2().int().nonnegative().default(300)
});
var LoggingLevelSchema = _enum(["debug", "info", "notice", "warning", "error", "critical", "alert", "emergency"]);
var SetLevelRequestParamsSchema = BaseRequestParamsSchema.extend({
  level: LoggingLevelSchema
});
var SetLevelRequestSchema = RequestSchema.extend({
  method: literal("logging/setLevel"),
  params: SetLevelRequestParamsSchema
});
var LoggingMessageNotificationParamsSchema = NotificationsParamsSchema.extend({
  level: LoggingLevelSchema,
  logger: string2().optional(),
  data: unknown()
});
var LoggingMessageNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/message"),
  params: LoggingMessageNotificationParamsSchema
});
var ModelHintSchema = object({
  name: string2().optional()
});
var ModelPreferencesSchema = object({
  hints: array(ModelHintSchema).optional(),
  costPriority: number2().min(0).max(1).optional(),
  speedPriority: number2().min(0).max(1).optional(),
  intelligencePriority: number2().min(0).max(1).optional()
});
var ToolChoiceSchema = object({
  mode: _enum(["auto", "required", "none"]).optional()
});
var ToolResultContentSchema = object({
  type: literal("tool_result"),
  toolUseId: string2().describe("The unique identifier for the corresponding tool call."),
  content: array(ContentBlockSchema).default([]),
  structuredContent: object({}).loose().optional(),
  isError: boolean2().optional(),
  _meta: record(string2(), unknown()).optional()
});
var SamplingContentSchema = discriminatedUnion("type", [TextContentSchema, ImageContentSchema, AudioContentSchema]);
var SamplingMessageContentBlockSchema = discriminatedUnion("type", [
  TextContentSchema,
  ImageContentSchema,
  AudioContentSchema,
  ToolUseContentSchema,
  ToolResultContentSchema
]);
var SamplingMessageSchema = object({
  role: RoleSchema,
  content: union([SamplingMessageContentBlockSchema, array(SamplingMessageContentBlockSchema)]),
  _meta: record(string2(), unknown()).optional()
});
var CreateMessageRequestParamsSchema = TaskAugmentedRequestParamsSchema.extend({
  messages: array(SamplingMessageSchema),
  modelPreferences: ModelPreferencesSchema.optional(),
  systemPrompt: string2().optional(),
  includeContext: _enum(["none", "thisServer", "allServers"]).optional(),
  temperature: number2().optional(),
  maxTokens: number2().int(),
  stopSequences: array(string2()).optional(),
  metadata: AssertObjectSchema.optional(),
  tools: array(ToolSchema).optional(),
  toolChoice: ToolChoiceSchema.optional()
});
var CreateMessageRequestSchema = RequestSchema.extend({
  method: literal("sampling/createMessage"),
  params: CreateMessageRequestParamsSchema
});
var CreateMessageResultSchema = ResultSchema.extend({
  model: string2(),
  stopReason: optional(_enum(["endTurn", "stopSequence", "maxTokens"]).or(string2())),
  role: RoleSchema,
  content: SamplingContentSchema
});
var CreateMessageResultWithToolsSchema = ResultSchema.extend({
  model: string2(),
  stopReason: optional(_enum(["endTurn", "stopSequence", "maxTokens", "toolUse"]).or(string2())),
  role: RoleSchema,
  content: union([SamplingMessageContentBlockSchema, array(SamplingMessageContentBlockSchema)])
});
var BooleanSchemaSchema = object({
  type: literal("boolean"),
  title: string2().optional(),
  description: string2().optional(),
  default: boolean2().optional()
});
var StringSchemaSchema = object({
  type: literal("string"),
  title: string2().optional(),
  description: string2().optional(),
  minLength: number2().optional(),
  maxLength: number2().optional(),
  format: _enum(["email", "uri", "date", "date-time"]).optional(),
  default: string2().optional()
});
var NumberSchemaSchema = object({
  type: _enum(["number", "integer"]),
  title: string2().optional(),
  description: string2().optional(),
  minimum: number2().optional(),
  maximum: number2().optional(),
  default: number2().optional()
});
var UntitledSingleSelectEnumSchemaSchema = object({
  type: literal("string"),
  title: string2().optional(),
  description: string2().optional(),
  enum: array(string2()),
  default: string2().optional()
});
var TitledSingleSelectEnumSchemaSchema = object({
  type: literal("string"),
  title: string2().optional(),
  description: string2().optional(),
  oneOf: array(object({
    const: string2(),
    title: string2()
  })),
  default: string2().optional()
});
var LegacyTitledEnumSchemaSchema = object({
  type: literal("string"),
  title: string2().optional(),
  description: string2().optional(),
  enum: array(string2()),
  enumNames: array(string2()).optional(),
  default: string2().optional()
});
var SingleSelectEnumSchemaSchema = union([UntitledSingleSelectEnumSchemaSchema, TitledSingleSelectEnumSchemaSchema]);
var UntitledMultiSelectEnumSchemaSchema = object({
  type: literal("array"),
  title: string2().optional(),
  description: string2().optional(),
  minItems: number2().optional(),
  maxItems: number2().optional(),
  items: object({
    type: literal("string"),
    enum: array(string2())
  }),
  default: array(string2()).optional()
});
var TitledMultiSelectEnumSchemaSchema = object({
  type: literal("array"),
  title: string2().optional(),
  description: string2().optional(),
  minItems: number2().optional(),
  maxItems: number2().optional(),
  items: object({
    anyOf: array(object({
      const: string2(),
      title: string2()
    }))
  }),
  default: array(string2()).optional()
});
var MultiSelectEnumSchemaSchema = union([UntitledMultiSelectEnumSchemaSchema, TitledMultiSelectEnumSchemaSchema]);
var EnumSchemaSchema = union([LegacyTitledEnumSchemaSchema, SingleSelectEnumSchemaSchema, MultiSelectEnumSchemaSchema]);
var PrimitiveSchemaDefinitionSchema = union([EnumSchemaSchema, BooleanSchemaSchema, StringSchemaSchema, NumberSchemaSchema]);
var ElicitRequestFormParamsSchema = TaskAugmentedRequestParamsSchema.extend({
  mode: literal("form").optional(),
  message: string2(),
  requestedSchema: object({
    type: literal("object"),
    properties: record(string2(), PrimitiveSchemaDefinitionSchema),
    required: array(string2()).optional()
  })
});
var ElicitRequestURLParamsSchema = TaskAugmentedRequestParamsSchema.extend({
  mode: literal("url"),
  message: string2(),
  elicitationId: string2(),
  url: string2().url()
});
var ElicitRequestParamsSchema = union([ElicitRequestFormParamsSchema, ElicitRequestURLParamsSchema]);
var ElicitRequestSchema = RequestSchema.extend({
  method: literal("elicitation/create"),
  params: ElicitRequestParamsSchema
});
var ElicitationCompleteNotificationParamsSchema = NotificationsParamsSchema.extend({
  elicitationId: string2()
});
var ElicitationCompleteNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/elicitation/complete"),
  params: ElicitationCompleteNotificationParamsSchema
});
var ElicitResultSchema = ResultSchema.extend({
  action: _enum(["accept", "decline", "cancel"]),
  content: preprocess((val) => val === null ? undefined : val, record(string2(), union([string2(), number2(), boolean2(), array(string2())])).optional())
});
var ResourceTemplateReferenceSchema = object({
  type: literal("ref/resource"),
  uri: string2()
});
var PromptReferenceSchema = object({
  type: literal("ref/prompt"),
  name: string2()
});
var CompleteRequestParamsSchema = BaseRequestParamsSchema.extend({
  ref: union([PromptReferenceSchema, ResourceTemplateReferenceSchema]),
  argument: object({
    name: string2(),
    value: string2()
  }),
  context: object({
    arguments: record(string2(), string2()).optional()
  }).optional()
});
var CompleteRequestSchema = RequestSchema.extend({
  method: literal("completion/complete"),
  params: CompleteRequestParamsSchema
});
var CompleteResultSchema = ResultSchema.extend({
  completion: looseObject({
    values: array(string2()).max(100),
    total: optional(number2().int()),
    hasMore: optional(boolean2())
  })
});
var RootSchema = object({
  uri: string2().startsWith("file://"),
  name: string2().optional(),
  _meta: record(string2(), unknown()).optional()
});
var ListRootsRequestSchema = RequestSchema.extend({
  method: literal("roots/list"),
  params: BaseRequestParamsSchema.optional()
});
var ListRootsResultSchema = ResultSchema.extend({
  roots: array(RootSchema)
});
var RootsListChangedNotificationSchema = NotificationSchema.extend({
  method: literal("notifications/roots/list_changed"),
  params: NotificationsParamsSchema.optional()
});
var ClientRequestSchema = union([
  PingRequestSchema,
  InitializeRequestSchema,
  CompleteRequestSchema,
  SetLevelRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  ReadResourceRequestSchema,
  SubscribeRequestSchema,
  UnsubscribeRequestSchema,
  CallToolRequestSchema,
  ListToolsRequestSchema,
  GetTaskRequestSchema,
  GetTaskPayloadRequestSchema,
  ListTasksRequestSchema,
  CancelTaskRequestSchema
]);
var ClientNotificationSchema = union([
  CancelledNotificationSchema,
  ProgressNotificationSchema,
  InitializedNotificationSchema,
  RootsListChangedNotificationSchema,
  TaskStatusNotificationSchema
]);
var ClientResultSchema = union([
  EmptyResultSchema,
  CreateMessageResultSchema,
  CreateMessageResultWithToolsSchema,
  ElicitResultSchema,
  ListRootsResultSchema,
  GetTaskResultSchema,
  ListTasksResultSchema,
  CreateTaskResultSchema
]);
var ServerRequestSchema = union([
  PingRequestSchema,
  CreateMessageRequestSchema,
  ElicitRequestSchema,
  ListRootsRequestSchema,
  GetTaskRequestSchema,
  GetTaskPayloadRequestSchema,
  ListTasksRequestSchema,
  CancelTaskRequestSchema
]);
var ServerNotificationSchema = union([
  CancelledNotificationSchema,
  ProgressNotificationSchema,
  LoggingMessageNotificationSchema,
  ResourceUpdatedNotificationSchema,
  ResourceListChangedNotificationSchema,
  ToolListChangedNotificationSchema,
  PromptListChangedNotificationSchema,
  TaskStatusNotificationSchema,
  ElicitationCompleteNotificationSchema
]);
var ServerResultSchema = union([
  EmptyResultSchema,
  InitializeResultSchema,
  CompleteResultSchema,
  GetPromptResultSchema,
  ListPromptsResultSchema,
  ListResourcesResultSchema,
  ListResourceTemplatesResultSchema,
  ReadResourceResultSchema,
  CallToolResultSchema,
  ListToolsResultSchema,
  GetTaskResultSchema,
  ListTasksResultSchema,
  CreateTaskResultSchema
]);

class McpError extends Error {
  constructor(code, message, data) {
    super(`MCP error ${code}: ${message}`);
    this.code = code;
    this.data = data;
    this.name = "McpError";
  }
  static fromError(code, message, data) {
    if (code === ErrorCode.UrlElicitationRequired && data) {
      const errorData = data;
      if (errorData.elicitations) {
        return new UrlElicitationRequiredError(errorData.elicitations, message);
      }
    }
    return new McpError(code, message, data);
  }
}

class UrlElicitationRequiredError extends McpError {
  constructor(elicitations, message = `URL elicitation${elicitations.length > 1 ? "s" : ""} required`) {
    super(ErrorCode.UrlElicitationRequired, message, {
      elicitations
    });
  }
  get elicitations() {
    return this.data?.elicitations ?? [];
  }
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/experimental/tasks/interfaces.js
function isTerminal(status) {
  return status === "completed" || status === "failed" || status === "cancelled";
}

// node_modules/zod-to-json-schema/dist/esm/Options.js
var ignoreOverride = Symbol("Let zodToJsonSchema decide on which parser to use");
// node_modules/zod-to-json-schema/dist/esm/parsers/string.js
var ALPHA_NUMERIC = new Set("ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvxyz0123456789");
// node_modules/@modelcontextprotocol/sdk/dist/esm/server/zod-json-schema-compat.js
function getMethodLiteral(schema) {
  const shape = getObjectShape(schema);
  const methodSchema = shape?.method;
  if (!methodSchema) {
    throw new Error("Schema is missing a method literal");
  }
  const value = getLiteralValue(methodSchema);
  if (typeof value !== "string") {
    throw new Error("Schema method literal must be a string");
  }
  return value;
}
function parseWithCompat(schema, data) {
  const result = safeParse2(schema, data);
  if (!result.success) {
    throw result.error;
  }
  return result.data;
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/shared/protocol.js
var DEFAULT_REQUEST_TIMEOUT_MSEC = 60000;

class Protocol {
  constructor(_options) {
    this._options = _options;
    this._requestMessageId = 0;
    this._requestHandlers = new Map;
    this._requestHandlerAbortControllers = new Map;
    this._notificationHandlers = new Map;
    this._responseHandlers = new Map;
    this._progressHandlers = new Map;
    this._timeoutInfo = new Map;
    this._pendingDebouncedNotifications = new Set;
    this._taskProgressTokens = new Map;
    this._requestResolvers = new Map;
    this.setNotificationHandler(CancelledNotificationSchema, (notification) => {
      this._oncancel(notification);
    });
    this.setNotificationHandler(ProgressNotificationSchema, (notification) => {
      this._onprogress(notification);
    });
    this.setRequestHandler(PingRequestSchema, (_request) => ({}));
    this._taskStore = _options?.taskStore;
    this._taskMessageQueue = _options?.taskMessageQueue;
    if (this._taskStore) {
      this.setRequestHandler(GetTaskRequestSchema, async (request, extra) => {
        const task = await this._taskStore.getTask(request.params.taskId, extra.sessionId);
        if (!task) {
          throw new McpError(ErrorCode.InvalidParams, "Failed to retrieve task: Task not found");
        }
        return {
          ...task
        };
      });
      this.setRequestHandler(GetTaskPayloadRequestSchema, async (request, extra) => {
        const handleTaskResult = async () => {
          const taskId = request.params.taskId;
          if (!await this._taskStore.getTask(taskId, extra.sessionId)) {
            throw new McpError(ErrorCode.InvalidParams, `Task not found: ${taskId}`);
          }
          if (this._taskMessageQueue) {
            let queuedMessage;
            while (queuedMessage = await this._taskMessageQueue.dequeue(taskId, extra.sessionId)) {
              if (queuedMessage.type === "response" || queuedMessage.type === "error") {
                const message = queuedMessage.message;
                const requestId = message.id;
                const resolver = this._requestResolvers.get(requestId);
                if (resolver) {
                  this._requestResolvers.delete(requestId);
                  if (queuedMessage.type === "response") {
                    resolver(message);
                  } else {
                    const errorMessage = message;
                    const error = new McpError(errorMessage.error.code, errorMessage.error.message, errorMessage.error.data);
                    resolver(error);
                  }
                } else {
                  const messageType = queuedMessage.type === "response" ? "Response" : "Error";
                  this._onerror(new Error(`${messageType} handler missing for request ${requestId}`));
                }
                continue;
              }
              await this._transport?.send(queuedMessage.message, { relatedRequestId: extra.requestId });
            }
          }
          const task = await this._taskStore.getTask(taskId, extra.sessionId);
          if (!task) {
            throw new McpError(ErrorCode.InvalidParams, `Task not found: ${taskId}`);
          }
          if (!isTerminal(task.status)) {
            await this._waitForTaskUpdate(taskId, extra.signal, extra.sessionId);
            return await handleTaskResult();
          }
          if (isTerminal(task.status)) {
            const result = await this._taskStore.getTaskResult(taskId, extra.sessionId);
            this._clearTaskQueue(taskId, extra.sessionId);
            return {
              ...result,
              _meta: {
                ...result._meta,
                [RELATED_TASK_META_KEY]: {
                  taskId
                }
              }
            };
          }
          return await handleTaskResult();
        };
        return await handleTaskResult();
      });
      this.setRequestHandler(ListTasksRequestSchema, async (request, extra) => {
        try {
          const { tasks, nextCursor } = await this._taskStore.listTasks(request.params?.cursor, extra.sessionId);
          return {
            tasks,
            nextCursor,
            _meta: {}
          };
        } catch (error) {
          throw new McpError(ErrorCode.InvalidParams, `Failed to list tasks: ${error instanceof Error ? error.message : String(error)}`);
        }
      });
      this.setRequestHandler(CancelTaskRequestSchema, async (request, extra) => {
        try {
          const task = await this._taskStore.getTask(request.params.taskId, extra.sessionId);
          if (!task) {
            throw new McpError(ErrorCode.InvalidParams, `Task not found: ${request.params.taskId}`);
          }
          if (isTerminal(task.status)) {
            throw new McpError(ErrorCode.InvalidParams, `Cannot cancel task in terminal status: ${task.status}`);
          }
          await this._taskStore.updateTaskStatus(request.params.taskId, "cancelled", "Client cancelled task execution.", extra.sessionId);
          this._clearTaskQueue(request.params.taskId, extra.sessionId);
          const cancelledTask = await this._taskStore.getTask(request.params.taskId, extra.sessionId);
          if (!cancelledTask) {
            throw new McpError(ErrorCode.InvalidParams, `Task not found after cancellation: ${request.params.taskId}`);
          }
          return {
            _meta: {},
            ...cancelledTask
          };
        } catch (error) {
          if (error instanceof McpError) {
            throw error;
          }
          throw new McpError(ErrorCode.InvalidRequest, `Failed to cancel task: ${error instanceof Error ? error.message : String(error)}`);
        }
      });
    }
  }
  async _oncancel(notification) {
    if (!notification.params.requestId) {
      return;
    }
    const controller = this._requestHandlerAbortControllers.get(notification.params.requestId);
    controller?.abort(notification.params.reason);
  }
  _setupTimeout(messageId, timeout, maxTotalTimeout, onTimeout, resetTimeoutOnProgress = false) {
    this._timeoutInfo.set(messageId, {
      timeoutId: setTimeout(onTimeout, timeout),
      startTime: Date.now(),
      timeout,
      maxTotalTimeout,
      resetTimeoutOnProgress,
      onTimeout
    });
  }
  _resetTimeout(messageId) {
    const info = this._timeoutInfo.get(messageId);
    if (!info)
      return false;
    const totalElapsed = Date.now() - info.startTime;
    if (info.maxTotalTimeout && totalElapsed >= info.maxTotalTimeout) {
      this._timeoutInfo.delete(messageId);
      throw McpError.fromError(ErrorCode.RequestTimeout, "Maximum total timeout exceeded", {
        maxTotalTimeout: info.maxTotalTimeout,
        totalElapsed
      });
    }
    clearTimeout(info.timeoutId);
    info.timeoutId = setTimeout(info.onTimeout, info.timeout);
    return true;
  }
  _cleanupTimeout(messageId) {
    const info = this._timeoutInfo.get(messageId);
    if (info) {
      clearTimeout(info.timeoutId);
      this._timeoutInfo.delete(messageId);
    }
  }
  async connect(transport) {
    if (this._transport) {
      throw new Error("Already connected to a transport. Call close() before connecting to a new transport, or use a separate Protocol instance per connection.");
    }
    this._transport = transport;
    const _onclose = this.transport?.onclose;
    this._transport.onclose = () => {
      _onclose?.();
      this._onclose();
    };
    const _onerror = this.transport?.onerror;
    this._transport.onerror = (error) => {
      _onerror?.(error);
      this._onerror(error);
    };
    const _onmessage = this._transport?.onmessage;
    this._transport.onmessage = (message, extra) => {
      _onmessage?.(message, extra);
      if (isJSONRPCResultResponse(message) || isJSONRPCErrorResponse(message)) {
        this._onresponse(message);
      } else if (isJSONRPCRequest(message)) {
        this._onrequest(message, extra);
      } else if (isJSONRPCNotification(message)) {
        this._onnotification(message);
      } else {
        this._onerror(new Error(`Unknown message type: ${JSON.stringify(message)}`));
      }
    };
    await this._transport.start();
  }
  _onclose() {
    const responseHandlers = this._responseHandlers;
    this._responseHandlers = new Map;
    this._progressHandlers.clear();
    this._taskProgressTokens.clear();
    this._pendingDebouncedNotifications.clear();
    for (const info of this._timeoutInfo.values()) {
      clearTimeout(info.timeoutId);
    }
    this._timeoutInfo.clear();
    for (const controller of this._requestHandlerAbortControllers.values()) {
      controller.abort();
    }
    this._requestHandlerAbortControllers.clear();
    const error = McpError.fromError(ErrorCode.ConnectionClosed, "Connection closed");
    this._transport = undefined;
    this.onclose?.();
    for (const handler of responseHandlers.values()) {
      handler(error);
    }
  }
  _onerror(error) {
    this.onerror?.(error);
  }
  _onnotification(notification) {
    const handler = this._notificationHandlers.get(notification.method) ?? this.fallbackNotificationHandler;
    if (handler === undefined) {
      return;
    }
    Promise.resolve().then(() => handler(notification)).catch((error) => this._onerror(new Error(`Uncaught error in notification handler: ${error}`)));
  }
  _onrequest(request, extra) {
    const handler = this._requestHandlers.get(request.method) ?? this.fallbackRequestHandler;
    const capturedTransport = this._transport;
    const relatedTaskId = request.params?._meta?.[RELATED_TASK_META_KEY]?.taskId;
    const sessionId = capturedTransport?.sessionId;
    const store = this._taskStore;
    let relatedTaskFound = true;
    let relatedTaskLookup;
    if (relatedTaskId && store && this._taskMessageQueue && sessionId !== undefined) {
      relatedTaskFound = false;
      relatedTaskLookup = (async () => {
        if (!await store.getTask(relatedTaskId, sessionId)) {
          throw new McpError(ErrorCode.InvalidParams, `Task not found: ${relatedTaskId}`);
        }
        relatedTaskFound = true;
      })();
    }
    if (handler === undefined) {
      const errorResponse = {
        jsonrpc: "2.0",
        id: request.id,
        error: {
          code: ErrorCode.MethodNotFound,
          message: "Method not found"
        }
      };
      if (relatedTaskId && relatedTaskLookup) {
        const queuedError = { type: "error", message: errorResponse, timestamp: Date.now() };
        relatedTaskLookup.then(() => this._enqueueTaskMessage(relatedTaskId, queuedError, sessionId), () => capturedTransport?.send(errorResponse)).catch((error) => this._onerror(new Error(`Failed to send an error response: ${error}`)));
      } else if (relatedTaskId && this._taskMessageQueue) {
        this._enqueueTaskMessage(relatedTaskId, {
          type: "error",
          message: errorResponse,
          timestamp: Date.now()
        }, capturedTransport?.sessionId).catch((error) => this._onerror(new Error(`Failed to enqueue error response: ${error}`)));
      } else {
        capturedTransport?.send(errorResponse).catch((error) => this._onerror(new Error(`Failed to send an error response: ${error}`)));
      }
      return;
    }
    const abortController = new AbortController;
    this._requestHandlerAbortControllers.set(request.id, abortController);
    const taskCreationParams = isTaskAugmentedRequestParams(request.params) ? request.params.task : undefined;
    const taskStore = this._taskStore ? this.requestTaskStore(request, capturedTransport?.sessionId) : undefined;
    const fullExtra = {
      signal: abortController.signal,
      sessionId: capturedTransport?.sessionId,
      _meta: request.params?._meta,
      sendNotification: async (notification) => {
        if (abortController.signal.aborted)
          return;
        const notificationOptions = { relatedRequestId: request.id };
        if (relatedTaskId) {
          notificationOptions.relatedTask = { taskId: relatedTaskId };
        }
        await this.notification(notification, notificationOptions);
      },
      sendRequest: async (r, resultSchema, options) => {
        if (abortController.signal.aborted) {
          throw new McpError(ErrorCode.ConnectionClosed, "Request was cancelled");
        }
        const requestOptions = { ...options, relatedRequestId: request.id };
        if (relatedTaskId && !requestOptions.relatedTask) {
          requestOptions.relatedTask = { taskId: relatedTaskId };
        }
        const effectiveTaskId = requestOptions.relatedTask?.taskId ?? relatedTaskId;
        if (effectiveTaskId && taskStore) {
          await taskStore.updateTaskStatus(effectiveTaskId, "input_required");
        }
        return await this.request(r, resultSchema, requestOptions);
      },
      authInfo: extra?.authInfo,
      requestId: request.id,
      requestInfo: extra?.requestInfo,
      taskId: relatedTaskId,
      taskStore,
      taskRequestedTtl: taskCreationParams?.ttl,
      closeSSEStream: extra?.closeSSEStream,
      closeStandaloneSSEStream: extra?.closeStandaloneSSEStream
    };
    (relatedTaskLookup ?? Promise.resolve()).then(() => {
      if (relatedTaskLookup && abortController.signal.aborted) {
        throw new McpError(ErrorCode.ConnectionClosed, "Request was cancelled");
      }
      if (taskCreationParams) {
        this.assertTaskHandlerCapability(request.method);
      }
    }).then(() => handler(request, fullExtra)).then(async (result) => {
      if (abortController.signal.aborted) {
        return;
      }
      const response = {
        result,
        jsonrpc: "2.0",
        id: request.id
      };
      if (relatedTaskId && this._taskMessageQueue) {
        await this._enqueueTaskMessage(relatedTaskId, {
          type: "response",
          message: response,
          timestamp: Date.now()
        }, capturedTransport?.sessionId);
      } else {
        await capturedTransport?.send(response);
      }
    }, async (error) => {
      if (abortController.signal.aborted) {
        return;
      }
      const errorResponse = {
        jsonrpc: "2.0",
        id: request.id,
        error: {
          code: Number.isSafeInteger(error["code"]) ? error["code"] : ErrorCode.InternalError,
          message: error.message ?? "Internal error",
          ...error["data"] !== undefined && { data: error["data"] }
        }
      };
      if (relatedTaskId && this._taskMessageQueue && relatedTaskFound) {
        await this._enqueueTaskMessage(relatedTaskId, {
          type: "error",
          message: errorResponse,
          timestamp: Date.now()
        }, capturedTransport?.sessionId);
      } else {
        await capturedTransport?.send(errorResponse);
      }
    }).catch((error) => this._onerror(new Error(`Failed to send response: ${error}`))).finally(() => {
      if (this._requestHandlerAbortControllers.get(request.id) === abortController) {
        this._requestHandlerAbortControllers.delete(request.id);
      }
    });
  }
  _onprogress(notification) {
    const { progressToken, ...params } = notification.params;
    const messageId = Number(progressToken);
    const handler = this._progressHandlers.get(messageId);
    if (!handler) {
      this._onerror(new Error(`Received a progress notification for an unknown token: ${JSON.stringify(notification)}`));
      return;
    }
    const responseHandler = this._responseHandlers.get(messageId);
    const timeoutInfo = this._timeoutInfo.get(messageId);
    if (timeoutInfo && responseHandler && timeoutInfo.resetTimeoutOnProgress) {
      try {
        this._resetTimeout(messageId);
      } catch (error) {
        this._responseHandlers.delete(messageId);
        this._progressHandlers.delete(messageId);
        this._cleanupTimeout(messageId);
        responseHandler(error);
        return;
      }
    }
    handler(params);
  }
  _onresponse(response) {
    const messageId = Number(response.id);
    const resolver = this._requestResolvers.get(messageId);
    if (resolver) {
      this._requestResolvers.delete(messageId);
      if (isJSONRPCResultResponse(response)) {
        resolver(response);
      } else {
        const error = new McpError(response.error.code, response.error.message, response.error.data);
        resolver(error);
      }
      return;
    }
    const handler = this._responseHandlers.get(messageId);
    if (handler === undefined) {
      this._onerror(new Error(`Received a response for an unknown message ID: ${JSON.stringify(response)}`));
      return;
    }
    this._responseHandlers.delete(messageId);
    this._cleanupTimeout(messageId);
    let isTaskResponse = false;
    if (isJSONRPCResultResponse(response) && response.result && typeof response.result === "object") {
      const result = response.result;
      if (result.task && typeof result.task === "object") {
        const task = result.task;
        if (typeof task.taskId === "string") {
          isTaskResponse = true;
          this._taskProgressTokens.set(task.taskId, messageId);
        }
      }
    }
    if (!isTaskResponse) {
      this._progressHandlers.delete(messageId);
    }
    if (isJSONRPCResultResponse(response)) {
      handler(response);
    } else {
      const error = McpError.fromError(response.error.code, response.error.message, response.error.data);
      handler(error);
    }
  }
  get transport() {
    return this._transport;
  }
  async close() {
    await this._transport?.close();
  }
  async* requestStream(request, resultSchema, options) {
    const { task } = options ?? {};
    if (!task) {
      try {
        const result = await this.request(request, resultSchema, options);
        yield { type: "result", result };
      } catch (error) {
        yield {
          type: "error",
          error: error instanceof McpError ? error : new McpError(ErrorCode.InternalError, String(error))
        };
      }
      return;
    }
    let taskId;
    try {
      const createResult = await this.request(request, CreateTaskResultSchema, options);
      if (createResult.task) {
        taskId = createResult.task.taskId;
        yield { type: "taskCreated", task: createResult.task };
      } else {
        throw new McpError(ErrorCode.InternalError, "Task creation did not return a task");
      }
      while (true) {
        const task = await this.getTask({ taskId }, options);
        yield { type: "taskStatus", task };
        if (isTerminal(task.status)) {
          if (task.status === "completed") {
            const result = await this.getTaskResult({ taskId }, resultSchema, options);
            yield { type: "result", result };
          } else if (task.status === "failed") {
            yield {
              type: "error",
              error: new McpError(ErrorCode.InternalError, `Task ${taskId} failed`)
            };
          } else if (task.status === "cancelled") {
            yield {
              type: "error",
              error: new McpError(ErrorCode.InternalError, `Task ${taskId} was cancelled`)
            };
          }
          return;
        }
        if (task.status === "input_required") {
          const result = await this.getTaskResult({ taskId }, resultSchema, options);
          yield { type: "result", result };
          return;
        }
        const pollInterval = task.pollInterval ?? this._options?.defaultTaskPollInterval ?? 1000;
        await new Promise((resolve) => setTimeout(resolve, pollInterval));
        options?.signal?.throwIfAborted();
      }
    } catch (error) {
      yield {
        type: "error",
        error: error instanceof McpError ? error : new McpError(ErrorCode.InternalError, String(error))
      };
    }
  }
  request(request, resultSchema, options) {
    const { relatedRequestId, resumptionToken, onresumptiontoken, task, relatedTask } = options ?? {};
    return new Promise((resolve, reject) => {
      const earlyReject = (error) => {
        reject(error);
      };
      if (!this._transport) {
        earlyReject(new Error("Not connected"));
        return;
      }
      if (this._options?.enforceStrictCapabilities === true) {
        try {
          this.assertCapabilityForMethod(request.method);
          if (task) {
            this.assertTaskCapability(request.method);
          }
        } catch (e) {
          earlyReject(e);
          return;
        }
      }
      options?.signal?.throwIfAborted();
      const messageId = this._requestMessageId++;
      const jsonrpcRequest = {
        ...request,
        jsonrpc: "2.0",
        id: messageId
      };
      if (options?.onprogress) {
        this._progressHandlers.set(messageId, options.onprogress);
        jsonrpcRequest.params = {
          ...request.params,
          _meta: {
            ...request.params?._meta || {},
            progressToken: messageId
          }
        };
      }
      if (task) {
        jsonrpcRequest.params = {
          ...jsonrpcRequest.params,
          task
        };
      }
      if (relatedTask) {
        jsonrpcRequest.params = {
          ...jsonrpcRequest.params,
          _meta: {
            ...jsonrpcRequest.params?._meta || {},
            [RELATED_TASK_META_KEY]: relatedTask
          }
        };
      }
      const cancel = (reason) => {
        this._responseHandlers.delete(messageId);
        this._progressHandlers.delete(messageId);
        this._cleanupTimeout(messageId);
        this._transport?.send({
          jsonrpc: "2.0",
          method: "notifications/cancelled",
          params: {
            requestId: messageId,
            reason: String(reason)
          }
        }, { relatedRequestId, resumptionToken, onresumptiontoken }).catch((error) => this._onerror(new Error(`Failed to send cancellation: ${error}`)));
        const error = reason instanceof McpError ? reason : new McpError(ErrorCode.RequestTimeout, String(reason));
        reject(error);
      };
      this._responseHandlers.set(messageId, (response) => {
        if (options?.signal?.aborted) {
          return;
        }
        if (response instanceof Error) {
          return reject(response);
        }
        try {
          const parseResult = safeParse2(resultSchema, response.result);
          if (!parseResult.success) {
            reject(parseResult.error);
          } else {
            resolve(parseResult.data);
          }
        } catch (error) {
          reject(error);
        }
      });
      options?.signal?.addEventListener("abort", () => {
        cancel(options?.signal?.reason);
      });
      const timeout = options?.timeout ?? DEFAULT_REQUEST_TIMEOUT_MSEC;
      const timeoutHandler = () => cancel(McpError.fromError(ErrorCode.RequestTimeout, "Request timed out", { timeout }));
      this._setupTimeout(messageId, timeout, options?.maxTotalTimeout, timeoutHandler, options?.resetTimeoutOnProgress ?? false);
      const relatedTaskId = relatedTask?.taskId;
      if (relatedTaskId) {
        const responseResolver = (response) => {
          const handler = this._responseHandlers.get(messageId);
          if (handler) {
            handler(response);
          } else {
            this._onerror(new Error(`Response handler missing for side-channeled request ${messageId}`));
          }
        };
        this._requestResolvers.set(messageId, responseResolver);
        this._enqueueTaskMessage(relatedTaskId, {
          type: "request",
          message: jsonrpcRequest,
          timestamp: Date.now()
        }).catch((error) => {
          this._cleanupTimeout(messageId);
          reject(error);
        });
      } else {
        this._transport.send(jsonrpcRequest, { relatedRequestId, resumptionToken, onresumptiontoken }).catch((error) => {
          this._cleanupTimeout(messageId);
          reject(error);
        });
      }
    });
  }
  async getTask(params, options) {
    return this.request({ method: "tasks/get", params }, GetTaskResultSchema, options);
  }
  async getTaskResult(params, resultSchema, options) {
    return this.request({ method: "tasks/result", params }, resultSchema, options);
  }
  async listTasks(params, options) {
    return this.request({ method: "tasks/list", params }, ListTasksResultSchema, options);
  }
  async cancelTask(params, options) {
    return this.request({ method: "tasks/cancel", params }, CancelTaskResultSchema, options);
  }
  async notification(notification, options) {
    if (!this._transport) {
      throw new Error("Not connected");
    }
    this.assertNotificationCapability(notification.method);
    const relatedTaskId = options?.relatedTask?.taskId;
    if (relatedTaskId) {
      const jsonrpcNotification = {
        ...notification,
        jsonrpc: "2.0",
        params: {
          ...notification.params,
          _meta: {
            ...notification.params?._meta || {},
            [RELATED_TASK_META_KEY]: options.relatedTask
          }
        }
      };
      await this._enqueueTaskMessage(relatedTaskId, {
        type: "notification",
        message: jsonrpcNotification,
        timestamp: Date.now()
      });
      return;
    }
    const debouncedMethods = this._options?.debouncedNotificationMethods ?? [];
    const canDebounce = debouncedMethods.includes(notification.method) && !notification.params && !options?.relatedRequestId && !options?.relatedTask;
    if (canDebounce) {
      if (this._pendingDebouncedNotifications.has(notification.method)) {
        return;
      }
      this._pendingDebouncedNotifications.add(notification.method);
      Promise.resolve().then(() => {
        this._pendingDebouncedNotifications.delete(notification.method);
        if (!this._transport) {
          return;
        }
        let jsonrpcNotification = {
          ...notification,
          jsonrpc: "2.0"
        };
        if (options?.relatedTask) {
          jsonrpcNotification = {
            ...jsonrpcNotification,
            params: {
              ...jsonrpcNotification.params,
              _meta: {
                ...jsonrpcNotification.params?._meta || {},
                [RELATED_TASK_META_KEY]: options.relatedTask
              }
            }
          };
        }
        this._transport?.send(jsonrpcNotification, options).catch((error) => this._onerror(error));
      });
      return;
    }
    let jsonrpcNotification = {
      ...notification,
      jsonrpc: "2.0"
    };
    if (options?.relatedTask) {
      jsonrpcNotification = {
        ...jsonrpcNotification,
        params: {
          ...jsonrpcNotification.params,
          _meta: {
            ...jsonrpcNotification.params?._meta || {},
            [RELATED_TASK_META_KEY]: options.relatedTask
          }
        }
      };
    }
    await this._transport.send(jsonrpcNotification, options);
  }
  setRequestHandler(requestSchema, handler) {
    const method = getMethodLiteral(requestSchema);
    this.assertRequestHandlerCapability(method);
    this._requestHandlers.set(method, (request, extra) => {
      const parsed = parseWithCompat(requestSchema, request);
      return Promise.resolve(handler(parsed, extra));
    });
  }
  removeRequestHandler(method) {
    this._requestHandlers.delete(method);
  }
  assertCanSetRequestHandler(method) {
    if (this._requestHandlers.has(method)) {
      throw new Error(`A request handler for ${method} already exists, which would be overridden`);
    }
  }
  setNotificationHandler(notificationSchema, handler) {
    const method = getMethodLiteral(notificationSchema);
    this._notificationHandlers.set(method, (notification) => {
      const parsed = parseWithCompat(notificationSchema, notification);
      return Promise.resolve(handler(parsed));
    });
  }
  removeNotificationHandler(method) {
    this._notificationHandlers.delete(method);
  }
  _cleanupTaskProgressHandler(taskId) {
    const progressToken = this._taskProgressTokens.get(taskId);
    if (progressToken !== undefined) {
      this._progressHandlers.delete(progressToken);
      this._taskProgressTokens.delete(taskId);
    }
  }
  async _enqueueTaskMessage(taskId, message, sessionId) {
    if (!this._taskStore || !this._taskMessageQueue) {
      throw new Error("Cannot enqueue task message: taskStore and taskMessageQueue are not configured");
    }
    const maxQueueSize = this._options?.maxTaskQueueSize;
    await this._taskMessageQueue.enqueue(taskId, message, sessionId ?? this._transport?.sessionId, maxQueueSize);
  }
  async _clearTaskQueue(taskId, sessionId) {
    if (this._taskMessageQueue) {
      const messages = await this._taskMessageQueue.dequeueAll(taskId, sessionId);
      for (const message of messages) {
        if (message.type === "request" && isJSONRPCRequest(message.message)) {
          const requestId = message.message.id;
          const resolver = this._requestResolvers.get(requestId);
          if (resolver) {
            resolver(new McpError(ErrorCode.InternalError, "Task cancelled or completed"));
            this._requestResolvers.delete(requestId);
          } else {
            this._onerror(new Error(`Resolver missing for request ${requestId} during task ${taskId} cleanup`));
          }
        }
      }
    }
  }
  async _waitForTaskUpdate(taskId, signal, sessionId) {
    let interval = this._options?.defaultTaskPollInterval ?? 1000;
    try {
      const task = await this._taskStore?.getTask(taskId, sessionId);
      if (task?.pollInterval) {
        interval = task.pollInterval;
      }
    } catch {}
    return new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(new McpError(ErrorCode.InvalidRequest, "Request cancelled"));
        return;
      }
      const timeoutId = setTimeout(resolve, interval);
      signal.addEventListener("abort", () => {
        clearTimeout(timeoutId);
        reject(new McpError(ErrorCode.InvalidRequest, "Request cancelled"));
      }, { once: true });
    });
  }
  requestTaskStore(request, sessionId) {
    const taskStore = this._taskStore;
    if (!taskStore) {
      throw new Error("No task store configured");
    }
    return {
      createTask: async (taskParams) => {
        if (!request) {
          throw new Error("No request provided");
        }
        return await taskStore.createTask(taskParams, request.id, {
          method: request.method,
          params: request.params
        }, sessionId);
      },
      getTask: async (taskId) => {
        const task = await taskStore.getTask(taskId, sessionId);
        if (!task) {
          throw new McpError(ErrorCode.InvalidParams, "Failed to retrieve task: Task not found");
        }
        return task;
      },
      storeTaskResult: async (taskId, status, result) => {
        await taskStore.storeTaskResult(taskId, status, result, sessionId);
        const task = await taskStore.getTask(taskId, sessionId);
        if (task) {
          const notification = TaskStatusNotificationSchema.parse({
            method: "notifications/tasks/status",
            params: task
          });
          await this.notification(notification);
          if (isTerminal(task.status)) {
            this._cleanupTaskProgressHandler(taskId);
          }
        }
      },
      getTaskResult: (taskId) => {
        return taskStore.getTaskResult(taskId, sessionId);
      },
      updateTaskStatus: async (taskId, status, statusMessage) => {
        const task = await taskStore.getTask(taskId, sessionId);
        if (!task) {
          throw new McpError(ErrorCode.InvalidParams, `Task "${taskId}" not found - it may have been cleaned up`);
        }
        if (isTerminal(task.status)) {
          throw new McpError(ErrorCode.InvalidParams, `Cannot update task "${taskId}" from terminal status "${task.status}" to "${status}". Terminal states (completed, failed, cancelled) cannot transition to other states.`);
        }
        await taskStore.updateTaskStatus(taskId, status, statusMessage, sessionId);
        const updatedTask = await taskStore.getTask(taskId, sessionId);
        if (updatedTask) {
          const notification = TaskStatusNotificationSchema.parse({
            method: "notifications/tasks/status",
            params: updatedTask
          });
          await this.notification(notification);
          if (isTerminal(updatedTask.status)) {
            this._cleanupTaskProgressHandler(taskId);
          }
        }
      },
      listTasks: (cursor) => {
        return taskStore.listTasks(cursor, sessionId);
      }
    };
  }
}
function isPlainObject2(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function mergeCapabilities(base, additional) {
  const result = { ...base };
  for (const key in additional) {
    const k = key;
    const addValue = additional[k];
    if (addValue === undefined)
      continue;
    const baseValue = result[k];
    if (isPlainObject2(baseValue) && isPlainObject2(addValue)) {
      result[k] = { ...baseValue, ...addValue };
    } else {
      result[k] = addValue;
    }
  }
  return result;
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/validation/ajv-provider.js
var import_ajv = __toESM(require_ajv(), 1);
var import_ajv_formats = __toESM(require_dist(), 1);
function createDefaultAjvInstance() {
  const ajv = new import_ajv.default({
    strict: false,
    validateFormats: true,
    validateSchema: false,
    allErrors: true
  });
  const addFormats = import_ajv_formats.default;
  addFormats(ajv);
  return ajv;
}

class AjvJsonSchemaValidator {
  constructor(ajv) {
    this._ajv = ajv ?? createDefaultAjvInstance();
  }
  getValidator(schema) {
    const ajvValidator = "$id" in schema && typeof schema.$id === "string" ? this._ajv.getSchema(schema.$id) ?? this._ajv.compile(schema) : this._ajv.compile(schema);
    return (input) => {
      const valid = ajvValidator(input);
      if (valid) {
        return {
          valid: true,
          data: input,
          errorMessage: undefined
        };
      } else {
        return {
          valid: false,
          data: undefined,
          errorMessage: this._ajv.errorsText(ajvValidator.errors)
        };
      }
    };
  }
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/experimental/tasks/server.js
class ExperimentalServerTasks {
  constructor(_server) {
    this._server = _server;
  }
  requestStream(request, resultSchema, options) {
    return this._server.requestStream(request, resultSchema, options);
  }
  createMessageStream(params, options) {
    const clientCapabilities = this._server.getClientCapabilities();
    if ((params.tools || params.toolChoice) && !clientCapabilities?.sampling?.tools) {
      throw new Error("Client does not support sampling tools capability.");
    }
    if (params.messages.length > 0) {
      const lastMessage = params.messages[params.messages.length - 1];
      const lastContent = Array.isArray(lastMessage.content) ? lastMessage.content : [lastMessage.content];
      const hasToolResults = lastContent.some((c) => c.type === "tool_result");
      const previousMessage = params.messages.length > 1 ? params.messages[params.messages.length - 2] : undefined;
      const previousContent = previousMessage ? Array.isArray(previousMessage.content) ? previousMessage.content : [previousMessage.content] : [];
      const hasPreviousToolUse = previousContent.some((c) => c.type === "tool_use");
      if (hasToolResults) {
        if (lastContent.some((c) => c.type !== "tool_result")) {
          throw new Error("The last message must contain only tool_result content if any is present");
        }
        if (!hasPreviousToolUse) {
          throw new Error("tool_result blocks are not matching any tool_use from the previous message");
        }
      }
      if (hasPreviousToolUse) {
        const toolUseIds = new Set(previousContent.filter((c) => c.type === "tool_use").map((c) => c.id));
        const toolResultIds = new Set(lastContent.filter((c) => c.type === "tool_result").map((c) => c.toolUseId));
        if (toolUseIds.size !== toolResultIds.size || ![...toolUseIds].every((id) => toolResultIds.has(id))) {
          throw new Error("ids of tool_result blocks and tool_use blocks from previous message do not match");
        }
      }
    }
    return this.requestStream({
      method: "sampling/createMessage",
      params
    }, CreateMessageResultSchema, options);
  }
  elicitInputStream(params, options) {
    const clientCapabilities = this._server.getClientCapabilities();
    const mode = params.mode ?? "form";
    switch (mode) {
      case "url": {
        if (!clientCapabilities?.elicitation?.url) {
          throw new Error("Client does not support url elicitation.");
        }
        break;
      }
      case "form": {
        if (!clientCapabilities?.elicitation?.form) {
          throw new Error("Client does not support form elicitation.");
        }
        break;
      }
    }
    const normalizedParams = mode === "form" && params.mode === undefined ? { ...params, mode: "form" } : params;
    return this.requestStream({
      method: "elicitation/create",
      params: normalizedParams
    }, ElicitResultSchema, options);
  }
  async getTask(taskId, options) {
    return this._server.getTask({ taskId }, options);
  }
  async getTaskResult(taskId, resultSchema, options) {
    return this._server.getTaskResult({ taskId }, resultSchema, options);
  }
  async listTasks(cursor, options) {
    return this._server.listTasks(cursor ? { cursor } : undefined, options);
  }
  async cancelTask(taskId, options) {
    return this._server.cancelTask({ taskId }, options);
  }
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/experimental/tasks/helpers.js
function assertToolsCallTaskCapability(requests, method, entityName) {
  if (!requests) {
    throw new Error(`${entityName} does not support task creation (required for ${method})`);
  }
  switch (method) {
    case "tools/call":
      if (!requests.tools?.call) {
        throw new Error(`${entityName} does not support task creation for tools/call (required for ${method})`);
      }
      break;
    default:
      break;
  }
}
function assertClientRequestTaskCapability(requests, method, entityName) {
  if (!requests) {
    throw new Error(`${entityName} does not support task creation (required for ${method})`);
  }
  switch (method) {
    case "sampling/createMessage":
      if (!requests.sampling?.createMessage) {
        throw new Error(`${entityName} does not support task creation for sampling/createMessage (required for ${method})`);
      }
      break;
    case "elicitation/create":
      if (!requests.elicitation?.create) {
        throw new Error(`${entityName} does not support task creation for elicitation/create (required for ${method})`);
      }
      break;
    default:
      break;
  }
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/index.js
class Server extends Protocol {
  constructor(_serverInfo, options) {
    super(options);
    this._serverInfo = _serverInfo;
    this._loggingLevels = new Map;
    this.LOG_LEVEL_SEVERITY = new Map(LoggingLevelSchema.options.map((level, index) => [level, index]));
    this.isMessageIgnored = (level, sessionId) => {
      const currentLevel = this._loggingLevels.get(sessionId);
      return currentLevel ? this.LOG_LEVEL_SEVERITY.get(level) < this.LOG_LEVEL_SEVERITY.get(currentLevel) : false;
    };
    this._capabilities = options?.capabilities ?? {};
    this._instructions = options?.instructions;
    this._jsonSchemaValidator = options?.jsonSchemaValidator ?? new AjvJsonSchemaValidator;
    this.setRequestHandler(InitializeRequestSchema, (request) => this._oninitialize(request));
    this.setNotificationHandler(InitializedNotificationSchema, () => this.oninitialized?.());
    if (this._capabilities.logging) {
      this.setRequestHandler(SetLevelRequestSchema, async (request, extra) => {
        const transportSessionId = extra.sessionId || extra.requestInfo?.headers["mcp-session-id"] || undefined;
        const { level } = request.params;
        const parseResult = LoggingLevelSchema.safeParse(level);
        if (parseResult.success) {
          this._loggingLevels.set(transportSessionId, parseResult.data);
        }
        return {};
      });
    }
  }
  get experimental() {
    if (!this._experimental) {
      this._experimental = {
        tasks: new ExperimentalServerTasks(this)
      };
    }
    return this._experimental;
  }
  registerCapabilities(capabilities) {
    if (this.transport) {
      throw new Error("Cannot register capabilities after connecting to transport");
    }
    this._capabilities = mergeCapabilities(this._capabilities, capabilities);
  }
  setRequestHandler(requestSchema, handler) {
    const shape = getObjectShape(requestSchema);
    const methodSchema = shape?.method;
    if (!methodSchema) {
      throw new Error("Schema is missing a method literal");
    }
    const methodValue = getLiteralValue(methodSchema);
    if (typeof methodValue !== "string") {
      throw new Error("Schema method literal must be a string");
    }
    const method = methodValue;
    if (method === "tools/call") {
      const wrappedHandler = async (request, extra) => {
        const validatedRequest = safeParse2(CallToolRequestSchema, request);
        if (!validatedRequest.success) {
          const errorMessage = validatedRequest.error instanceof Error ? validatedRequest.error.message : String(validatedRequest.error);
          throw new McpError(ErrorCode.InvalidParams, `Invalid tools/call request: ${errorMessage}`);
        }
        const { params } = validatedRequest.data;
        const result = await Promise.resolve(handler(request, extra));
        if (params.task) {
          const taskValidationResult = safeParse2(CreateTaskResultSchema, result);
          if (!taskValidationResult.success) {
            const errorMessage = taskValidationResult.error instanceof Error ? taskValidationResult.error.message : String(taskValidationResult.error);
            throw new McpError(ErrorCode.InvalidParams, `Invalid task creation result: ${errorMessage}`);
          }
          return taskValidationResult.data;
        }
        const validationResult = safeParse2(CallToolResultSchema, result);
        if (!validationResult.success) {
          const errorMessage = validationResult.error instanceof Error ? validationResult.error.message : String(validationResult.error);
          throw new McpError(ErrorCode.InvalidParams, `Invalid tools/call result: ${errorMessage}`);
        }
        return validationResult.data;
      };
      return super.setRequestHandler(requestSchema, wrappedHandler);
    }
    return super.setRequestHandler(requestSchema, handler);
  }
  assertCapabilityForMethod(method) {
    switch (method) {
      case "sampling/createMessage":
        if (!this._clientCapabilities?.sampling) {
          throw new Error(`Client does not support sampling (required for ${method})`);
        }
        break;
      case "elicitation/create":
        if (!this._clientCapabilities?.elicitation) {
          throw new Error(`Client does not support elicitation (required for ${method})`);
        }
        break;
      case "roots/list":
        if (!this._clientCapabilities?.roots) {
          throw new Error(`Client does not support listing roots (required for ${method})`);
        }
        break;
      case "ping":
        break;
    }
  }
  assertNotificationCapability(method) {
    switch (method) {
      case "notifications/message":
        if (!this._capabilities.logging) {
          throw new Error(`Server does not support logging (required for ${method})`);
        }
        break;
      case "notifications/resources/updated":
      case "notifications/resources/list_changed":
        if (!this._capabilities.resources) {
          throw new Error(`Server does not support notifying about resources (required for ${method})`);
        }
        break;
      case "notifications/tools/list_changed":
        if (!this._capabilities.tools) {
          throw new Error(`Server does not support notifying of tool list changes (required for ${method})`);
        }
        break;
      case "notifications/prompts/list_changed":
        if (!this._capabilities.prompts) {
          throw new Error(`Server does not support notifying of prompt list changes (required for ${method})`);
        }
        break;
      case "notifications/elicitation/complete":
        if (!this._clientCapabilities?.elicitation?.url) {
          throw new Error(`Client does not support URL elicitation (required for ${method})`);
        }
        break;
      case "notifications/cancelled":
        break;
      case "notifications/progress":
        break;
    }
  }
  assertRequestHandlerCapability(method) {
    if (!this._capabilities) {
      return;
    }
    switch (method) {
      case "completion/complete":
        if (!this._capabilities.completions) {
          throw new Error(`Server does not support completions (required for ${method})`);
        }
        break;
      case "logging/setLevel":
        if (!this._capabilities.logging) {
          throw new Error(`Server does not support logging (required for ${method})`);
        }
        break;
      case "prompts/get":
      case "prompts/list":
        if (!this._capabilities.prompts) {
          throw new Error(`Server does not support prompts (required for ${method})`);
        }
        break;
      case "resources/list":
      case "resources/templates/list":
      case "resources/read":
        if (!this._capabilities.resources) {
          throw new Error(`Server does not support resources (required for ${method})`);
        }
        break;
      case "tools/call":
      case "tools/list":
        if (!this._capabilities.tools) {
          throw new Error(`Server does not support tools (required for ${method})`);
        }
        break;
      case "tasks/get":
      case "tasks/list":
      case "tasks/result":
      case "tasks/cancel":
        if (!this._capabilities.tasks) {
          throw new Error(`Server does not support tasks capability (required for ${method})`);
        }
        break;
      case "ping":
      case "initialize":
        break;
    }
  }
  assertTaskCapability(method) {
    assertClientRequestTaskCapability(this._clientCapabilities?.tasks?.requests, method, "Client");
  }
  assertTaskHandlerCapability(method) {
    if (!this._capabilities) {
      return;
    }
    assertToolsCallTaskCapability(this._capabilities.tasks?.requests, method, "Server");
  }
  async _oninitialize(request) {
    const requestedVersion = request.params.protocolVersion;
    this._clientCapabilities = request.params.capabilities;
    this._clientVersion = request.params.clientInfo;
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion) ? requestedVersion : LATEST_PROTOCOL_VERSION;
    return {
      protocolVersion,
      capabilities: this.getCapabilities(),
      serverInfo: this._serverInfo,
      ...this._instructions && { instructions: this._instructions }
    };
  }
  getClientCapabilities() {
    return this._clientCapabilities;
  }
  getClientVersion() {
    return this._clientVersion;
  }
  getCapabilities() {
    return this._capabilities;
  }
  async ping() {
    return this.request({ method: "ping" }, EmptyResultSchema);
  }
  async createMessage(params, options) {
    if (params.tools || params.toolChoice) {
      if (!this._clientCapabilities?.sampling?.tools) {
        throw new Error("Client does not support sampling tools capability.");
      }
    }
    if (params.messages.length > 0) {
      const lastMessage = params.messages[params.messages.length - 1];
      const lastContent = Array.isArray(lastMessage.content) ? lastMessage.content : [lastMessage.content];
      const hasToolResults = lastContent.some((c) => c.type === "tool_result");
      const previousMessage = params.messages.length > 1 ? params.messages[params.messages.length - 2] : undefined;
      const previousContent = previousMessage ? Array.isArray(previousMessage.content) ? previousMessage.content : [previousMessage.content] : [];
      const hasPreviousToolUse = previousContent.some((c) => c.type === "tool_use");
      if (hasToolResults) {
        if (lastContent.some((c) => c.type !== "tool_result")) {
          throw new Error("The last message must contain only tool_result content if any is present");
        }
        if (!hasPreviousToolUse) {
          throw new Error("tool_result blocks are not matching any tool_use from the previous message");
        }
      }
      if (hasPreviousToolUse) {
        const toolUseIds = new Set(previousContent.filter((c) => c.type === "tool_use").map((c) => c.id));
        const toolResultIds = new Set(lastContent.filter((c) => c.type === "tool_result").map((c) => c.toolUseId));
        if (toolUseIds.size !== toolResultIds.size || ![...toolUseIds].every((id) => toolResultIds.has(id))) {
          throw new Error("ids of tool_result blocks and tool_use blocks from previous message do not match");
        }
      }
    }
    if (params.tools) {
      return this.request({ method: "sampling/createMessage", params }, CreateMessageResultWithToolsSchema, options);
    }
    return this.request({ method: "sampling/createMessage", params }, CreateMessageResultSchema, options);
  }
  async elicitInput(params, options) {
    const mode = params.mode ?? "form";
    switch (mode) {
      case "url": {
        if (!this._clientCapabilities?.elicitation?.url) {
          throw new Error("Client does not support url elicitation.");
        }
        const urlParams = params;
        return this.request({ method: "elicitation/create", params: urlParams }, ElicitResultSchema, options);
      }
      case "form": {
        if (!this._clientCapabilities?.elicitation?.form) {
          throw new Error("Client does not support form elicitation.");
        }
        const formParams = params.mode === "form" ? params : { ...params, mode: "form" };
        const result = await this.request({ method: "elicitation/create", params: formParams }, ElicitResultSchema, options);
        if (result.action === "accept" && result.content && formParams.requestedSchema) {
          try {
            const validator = this._jsonSchemaValidator.getValidator(formParams.requestedSchema);
            const validationResult = validator(result.content);
            if (!validationResult.valid) {
              throw new McpError(ErrorCode.InvalidParams, `Elicitation response content does not match requested schema: ${validationResult.errorMessage}`);
            }
          } catch (error) {
            if (error instanceof McpError) {
              throw error;
            }
            throw new McpError(ErrorCode.InternalError, `Error validating elicitation response: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
        return result;
      }
    }
  }
  createElicitationCompletionNotifier(elicitationId, options) {
    if (!this._clientCapabilities?.elicitation?.url) {
      throw new Error("Client does not support URL elicitation (required for notifications/elicitation/complete)");
    }
    return () => this.notification({
      method: "notifications/elicitation/complete",
      params: {
        elicitationId
      }
    }, options);
  }
  async listRoots(params, options) {
    return this.request({ method: "roots/list", params }, ListRootsResultSchema, options);
  }
  async sendLoggingMessage(params, sessionId) {
    if (this._capabilities.logging) {
      if (!this.isMessageIgnored(params.level, sessionId)) {
        return this.notification({ method: "notifications/message", params });
      }
    }
  }
  async sendResourceUpdated(params) {
    return this.notification({
      method: "notifications/resources/updated",
      params
    });
  }
  async sendResourceListChanged() {
    return this.notification({
      method: "notifications/resources/list_changed"
    });
  }
  async sendToolListChanged() {
    return this.notification({ method: "notifications/tools/list_changed" });
  }
  async sendPromptListChanged() {
    return this.notification({ method: "notifications/prompts/list_changed" });
  }
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/stdio.js
import process2 from "process";

// node_modules/@modelcontextprotocol/sdk/dist/esm/shared/stdio.js
var STDIO_DEFAULT_MAX_BUFFER_SIZE = 10 * 1024 * 1024;

class ReadBuffer {
  constructor(options) {
    this._maxBufferSize = options?.maxBufferSize ?? STDIO_DEFAULT_MAX_BUFFER_SIZE;
  }
  append(chunk) {
    const newSize = (this._buffer?.length ?? 0) + chunk.length;
    if (newSize > this._maxBufferSize) {
      this.clear();
      throw new Error(`ReadBuffer exceeded maximum size of ${this._maxBufferSize} bytes`);
    }
    this._buffer = this._buffer ? Buffer.concat([this._buffer, chunk]) : chunk;
  }
  readMessage() {
    if (!this._buffer) {
      return null;
    }
    const index = this._buffer.indexOf(`
`);
    if (index === -1) {
      return null;
    }
    const line = this._buffer.toString("utf8", 0, index).replace(/\r$/, "");
    this._buffer = this._buffer.subarray(index + 1);
    return deserializeMessage(line);
  }
  clear() {
    this._buffer = undefined;
  }
}
function deserializeMessage(line) {
  return JSONRPCMessageSchema.parse(JSON.parse(line));
}
function serializeMessage(message) {
  return JSON.stringify(message) + `
`;
}

// node_modules/@modelcontextprotocol/sdk/dist/esm/server/stdio.js
class StdioServerTransport {
  constructor(_stdin = process2.stdin, _stdout = process2.stdout, options) {
    this._stdin = _stdin;
    this._stdout = _stdout;
    this._started = false;
    this._ondata = (chunk) => {
      try {
        this._readBuffer.append(chunk);
        this.processReadBuffer();
      } catch (error) {
        this.onerror?.(error);
        this.close().catch(() => {});
      }
    };
    this._onerror = (error) => {
      this.onerror?.(error);
    };
    this._readBuffer = new ReadBuffer({ maxBufferSize: options?.maxBufferSize });
  }
  async start() {
    if (this._started) {
      throw new Error("StdioServerTransport already started! If using Server class, note that connect() calls start() automatically.");
    }
    this._started = true;
    this._stdin.on("data", this._ondata);
    this._stdin.on("error", this._onerror);
  }
  processReadBuffer() {
    while (true) {
      try {
        const message = this._readBuffer.readMessage();
        if (message === null) {
          break;
        }
        this.onmessage?.(message);
      } catch (error) {
        this.onerror?.(error);
      }
    }
  }
  async close() {
    this._stdin.off("data", this._ondata);
    this._stdin.off("error", this._onerror);
    const remainingDataListeners = this._stdin.listenerCount("data");
    if (remainingDataListeners === 0) {
      this._stdin.pause();
    }
    this._readBuffer.clear();
    this.onclose?.();
  }
  send(message) {
    return new Promise((resolve) => {
      const json = serializeMessage(message);
      if (this._stdout.write(json)) {
        resolve();
      } else {
        this._stdout.once("drain", resolve);
      }
    });
  }
}

// src/core/redact.ts
var patterns = [
  [/\bAKIA[0-9A-Z]{16}\b/g, "[REDACTED:aws-key]"],
  [/\bASIA[0-9A-Z]{16}\b/g, "[REDACTED:aws-sts-key]"],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}\b/g, "[REDACTED:github-token]"],
  [/\bgithub_pat_[A-Za-z0-9_]{60,}\b/g, "[REDACTED:github-pat]"],
  [/\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{20,}\b/g, "[REDACTED:stripe-key]"],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g, "[REDACTED:slack-token]"],
  [/\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, "[REDACTED:jwt]"],
  [/\bAIza[0-9A-Za-z_-]{35}\b/g, "[REDACTED:google-api-key]"],
  [/\bsk-ant-[A-Za-z0-9_-]{40,}\b/g, "[REDACTED:anthropic-key]"],
  [/\bsk-proj-[A-Za-z0-9_-]{40,}\b/g, "[REDACTED:openai-key]"],
  [/\bsk-[A-Za-z0-9]{32,}\b/g, "[REDACTED:openai-key]"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, "[REDACTED:private-key]"]
];
function redact(input) {
  let output = input;
  for (const [pattern, replacement] of patterns)
    output = output.replace(pattern, replacement);
  output = output.replace(/(Bearer\s+)[A-Za-z0-9_./+=-]{20,}/gi, "$1[REDACTED:bearer]");
  output = output.replace(/(Basic\s+)[A-Za-z0-9+/=]{16,}/g, "$1[REDACTED:basic-auth]");
  return output.replace(/((?:api[_-]?key|api[_-]?secret|access[_-]?token|auth[_-]?token|secret[_-]?key|client[_-]?secret|private[_-]?key|password|passwd)\s*[:=]\s*["']?)([A-Za-z0-9_./+=-]{12,})(["']?)/gi, "$1[REDACTED:secret]$3");
}

// src/core/adb.ts
var defaultAdbPath = "adb";
var defaultOutputMaxChars = 8000;
function setAdbDefaults(options) {
  if (options.adb_path?.trim())
    defaultAdbPath = options.adb_path.trim();
  if (typeof options.output_max_chars === "number" && Number.isFinite(options.output_max_chars)) {
    defaultOutputMaxChars = Math.max(1, Math.floor(options.output_max_chars));
  }
}
function bounded(value, limit) {
  const sanitized = redact(value ?? "");
  return { text: sanitized.slice(0, limit), clipped: sanitized.length > limit };
}
async function runAdbCommand(command, serial, options) {
  const run = options.processRun ?? (async () => {
    throw new Error("ADB process runner is not configured.");
  });
  const limit = options.outputMaxChars ?? defaultOutputMaxChars;
  try {
    const result = await run(command, { timeoutMs: options.timeoutMs });
    const exitCode = result.exitCode ?? result.code ?? null;
    const stdout = bounded(result.stdout, limit);
    const stderr = bounded(result.stderr, limit);
    const isStdoutTruncated = (result.isStdoutTruncated ?? false) || stdout.clipped;
    const isStderrTruncated = (result.isStderrTruncated ?? false) || stderr.clipped;
    const ok = exitCode === 0;
    return {
      ok,
      command,
      serial,
      exitCode,
      timedOut: false,
      stdout: stdout.text,
      stderr: stderr.text,
      isStdoutTruncated,
      isStderrTruncated,
      complete: !isStdoutTruncated && !isStderrTruncated,
      ...ok ? {} : { error: `adb exited with status ${String(exitCode)}${isStderrTruncated ? " (stderr partial)" : ""}` }
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const timedOut = /timeout|timed out/i.test(message);
    const stderr = bounded(message, limit);
    return {
      ok: false,
      command,
      serial,
      exitCode: null,
      timedOut,
      stdout: "",
      stderr: stderr.text,
      isStdoutTruncated: false,
      isStderrTruncated: stderr.clipped,
      complete: !stderr.clipped,
      error: timedOut ? `adb command timed out: ${stderr.text}` : `adb process failed: ${stderr.text}`
    };
  }
}
function runAdb(argvTail, serial, options) {
  const adbPath = options.adbPath ?? defaultAdbPath;
  return runAdbCommand([adbPath, "-s", serial, ...argvTail], serial, options);
}
function listAdbDevices(options = {}) {
  const adbPath = options.adbPath ?? defaultAdbPath;
  return runAdbCommand([adbPath, "devices", "-l"], "", { ...options, timeoutMs: 1e4 });
}
function runAdbDiagnostic(argvTail, serial, options = {}) {
  return runAdb(argvTail, serial, { ...options, timeoutMs: 1e4 });
}
function runAdbInstall(apkPath, serial, options = {}) {
  return runAdb(["install", "-r", apkPath], serial, { ...options, timeoutMs: 120000 });
}

// src/core/targets.ts
function parseInstalledPackages(output) {
  return [...new Set(output.split(/\r?\n/).flatMap((line) => {
    const match = line.trim().match(/^package:([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)+)$/);
    return match ? [match[1]] : [];
  }))].sort();
}
function parseAdbDevices(output) {
  const devices = [];
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("List of devices attached"))
      continue;
    const match = line.match(/^(\S+)\s+(\S+)(?:\s+(.*))?$/);
    if (!match)
      continue;
    devices.push({ serial: match[1], state: match[2], details: match[3] ?? "" });
  }
  return devices;
}
function chooseDevice(devices, defaultSerial, storedSerial) {
  const available = devices.filter((device) => device.state === "device");
  const preferred = [defaultSerial, storedSerial].find((serial) => serial && available.some((device) => device.serial === serial));
  if (preferred)
    return { selected: available.find((device) => device.serial === preferred) ?? null, choices: devices };
  if (available.length === 1)
    return { selected: available[0], choices: devices };
  if (available.length > 1)
    return { selected: null, choices: devices, reason: "multiple-devices" };
  return { selected: null, choices: devices, reason: "no-available-device" };
}
function matchingBrace(source, open) {
  let depth = 0;
  let quote = "";
  let escaped = false;
  for (let index = open;index < source.length; index++) {
    const char = source[index];
    if (quote) {
      if (escaped)
        escaped = false;
      else if (char === "\\")
        escaped = true;
      else if (char === quote)
        quote = "";
      continue;
    }
    if (char === '"' || char === "'")
      quote = char;
    else if (char === "{")
      depth++;
    else if (char === "}" && --depth === 0)
      return index;
  }
  return -1;
}
function blockBody(source, expression) {
  const match = expression.exec(source);
  if (!match || match.index === undefined)
    return null;
  const open = source.indexOf("{", match.index + match[0].length - 1);
  const close = matchingBrace(source, open);
  return close < 0 ? null : source.slice(open + 1, close);
}
function namedBlocks(source) {
  const result = [];
  const header = /(?:^|[;\n\r])\s*([A-Za-z_][\w]*)\s*\{/g;
  let match;
  while (match = header.exec(source)) {
    const open = source.indexOf("{", match.index + match[0].length - 1);
    const close = matchingBrace(source, open);
    if (close < 0)
      continue;
    result.push({ name: match[1], body: source.slice(open + 1, close) });
    header.lastIndex = close + 1;
  }
  return result;
}
function staticString(body, key) {
  const expression = new RegExp(`\\b${key}\\s*(?:(?:=|\\+=)\\s*|\\s+)([^\\n;]+)`);
  const match = expression.exec(body);
  if (!match)
    return { value: "", dynamic: false };
  const literal = match[1].trim().match(/^["']([^"']*)["']$/);
  return literal ? { value: literal[1], dynamic: false } : { value: null, dynamic: true };
}
function staticStringList(body, key) {
  const expression = new RegExp(`\\b${key}\\s*(?:=|\\+=)\\s*([^\\n;]+)`);
  const match = expression.exec(body);
  if (!match)
    return { values: [], dynamic: false };
  const source = match[1].trim();
  const values = [...source.matchAll(/["']([^"']*)["']/g)].map((item) => item[1]);
  const remainder = source.replace(/["'][^"']*["']/g, "").replace(/[\[\],\s]/g, "");
  return { values, dynamic: remainder.length > 0 || values.length === 0 };
}
function parseGradleVariants(source) {
  const android = blockBody(source, /\bandroid\s*\{/);
  if (android === null)
    return { unresolved: true, reason: "android-block-not-found" };
  const config = blockBody(android, /\bdefaultConfig\s*\{/);
  const baseResult = config ? staticString(config, "applicationId") : { value: "", dynamic: false };
  if (baseResult.dynamic)
    return { unresolved: true, reason: "dynamic-application-id" };
  const baseId = baseResult.value ?? "";
  if (!baseId)
    return { unresolved: true, reason: "application-id-not-found" };
  const defaultSuffixResult = config ? staticString(config, "applicationIdSuffix") : { value: "", dynamic: false };
  if (defaultSuffixResult.dynamic)
    return { unresolved: true, reason: "dynamic-application-id-suffix" };
  const defaultSuffix = defaultSuffixResult.value ?? "";
  const buildTypesBlock = blockBody(android, /\bbuildTypes\s*\{/);
  const flavorsBlock = blockBody(android, /\bproductFlavors\s*\{/);
  const buildTypes = buildTypesBlock ? namedBlocks(buildTypesBlock) : [];
  const flavors = flavorsBlock ? namedBlocks(flavorsBlock) : [];
  const dimensionsResult = staticStringList(android, "flavorDimensions");
  if (dimensionsResult.dynamic)
    return { unresolved: true, reason: "dynamic-flavor-dimensions" };
  const dimensions = dimensionsResult.values;
  const normalizedBuildTypes = buildTypes.length ? buildTypes : [{ name: "main", body: "" }];
  const flavorsByDimension = new Map;
  for (const flavor of flavors) {
    const flavorDimension = staticString(flavor.body, "dimension");
    if (flavorDimension.dynamic)
      return { unresolved: true, reason: "dynamic-flavor-dimension" };
    const dimension = flavorDimension.value || (dimensions.length === 1 ? dimensions[0] : dimensions.length === 0 ? "default" : "");
    if (!dimension)
      return { unresolved: true, reason: "flavor-dimension-not-found" };
    const result = staticString(flavor.body, "applicationIdSuffix");
    if (result.dynamic)
      return { unresolved: true, reason: "dynamic-application-id-suffix" };
    const flavorApplicationId = staticString(flavor.body, "applicationId");
    if (flavorApplicationId.dynamic)
      return { unresolved: true, reason: "dynamic-application-id" };
    const group = flavorsByDimension.get(dimension) ?? [];
    group.push({ name: flavor.name, suffix: result.value ?? "", applicationId: flavorApplicationId.value ?? "" });
    flavorsByDimension.set(dimension, group);
  }
  if (dimensions.some((dimension) => !flavorsByDimension.has(dimension))) {
    return { unresolved: true, reason: "flavor-dimension-has-no-flavors" };
  }
  if (!flavors.length)
    flavorsByDimension.set("default", [{ name: "", suffix: "", applicationId: "" }]);
  const dimensionOrder = dimensions.length ? dimensions : [...flavorsByDimension.keys()];
  let combinations = [[]];
  for (const dimension of dimensionOrder) {
    const group = flavorsByDimension.get(dimension);
    if (!group)
      return { unresolved: true, reason: "flavor-dimension-not-found" };
    combinations = combinations.flatMap((combination) => group.map((flavor) => [...combination, flavor]));
  }
  const buildSuffixes = [];
  for (const buildType of normalizedBuildTypes) {
    const result = staticString(buildType.body, "applicationIdSuffix");
    if (result.dynamic)
      return { unresolved: true, reason: "dynamic-application-id-suffix" };
    buildSuffixes.push({ name: buildType.name, suffix: result.value ?? "" });
  }
  const variants = [];
  for (const combination of combinations) {
    for (const buildType of buildSuffixes) {
      const flavorIds = combination.map((flavor) => flavor.applicationId).filter(Boolean);
      if (new Set(flavorIds).size > 1)
        return { unresolved: true, reason: "conflicting-flavor-application-id" };
      const names = [...combination.map((flavor) => flavor.name), ...buildType.name === "main" ? [] : [buildType.name]].filter(Boolean);
      const name = names.map((part, index) => index ? part[0].toUpperCase() + part.slice(1) : part).join("") || "main";
      const flavorSuffix = combination.map((flavor) => flavor.suffix).join("");
      variants.push({ name, applicationId: `${flavorIds[0] || baseId}${defaultSuffix}${flavorSuffix}${buildType.suffix}` });
    }
  }
  return variants;
}
function collectGradleVariants(sources, appIdOverride = "") {
  if (appIdOverride.trim())
    return [{ name: "override", applicationId: appIdOverride.trim() }];
  const variants = [];
  for (const source of sources) {
    const parsed = parseGradleVariants(source.content);
    if (!Array.isArray(parsed)) {
      if (parsed.reason === "application-id-not-found" || parsed.reason === "android-block-not-found")
        continue;
      return parsed;
    }
    variants.push(...parsed);
  }
  const unique = new Map;
  for (const variant of variants)
    unique.set(variant.applicationId, variant);
  return unique.size ? [...unique.values()] : { unresolved: true, reason: "application-id-not-found" };
}
var excludedDirectories = new Set(["build", ".gradle", "node_modules"]);
var maxGradleDepth = 5;
function entryPath(entry, parent) {
  if (typeof entry === "string")
    return entry.startsWith("/") ? entry : `${parent.replace(/\/$/, "")}/${entry}`;
  const value = entry.path ?? entry.name ?? "";
  return value.startsWith("/") ? value : `${parent.replace(/\/$/, "")}/${value}`;
}
async function findGradleFiles(root, list, depthLimit = maxGradleDepth) {
  const pending = [{ path: root, depth: 0 }];
  const found = [];
  while (pending.length) {
    const current = pending.shift();
    if (current.depth > depthLimit)
      continue;
    const entries = await list(current.path);
    for (const entry of entries) {
      const path = entryPath(entry, current.path);
      const name = path.split("/").filter(Boolean).at(-1) ?? "";
      if (typeof entry !== "string" && entry.isLink)
        continue;
      if (excludedDirectories.has(name))
        continue;
      const isDirectory = typeof entry !== "string" && entry.kind === "dir";
      if (isDirectory && current.depth < depthLimit)
        pending.push({ path, depth: current.depth + 1 });
      else if (/^build\.gradle(?:\.kts)?$/.test(name))
        found.push(path);
    }
  }
  return found.sort();
}
async function canonicalRepoPath(path, stat) {
  const result = await stat(path, { resolve: true });
  if (!result.realPath)
    throw new Error("Failed to resolve canonical repository path.");
  return result.realPath;
}
async function currentRepoPath(api) {
  const repo = await api.session.repo();
  return repo?.root || await api.session.cwd();
}
async function findCurrentRepoGradleFiles(api) {
  const repo = await currentRepoPath(api);
  const canonical = await canonicalRepoPath(repo, api.fs.stat);
  return findGradleFiles(canonical, (path) => api.fs.list(path));
}
async function resolveCurrentRepoVariants(appIdOverride = "", api) {
  const files = await findCurrentRepoGradleFiles(api);
  const sources = await Promise.all(files.map(async (path) => ({ path, content: await api.fs.read(path) })));
  return collectGradleVariants(sources, appIdOverride);
}

// src/core/diagnostics.ts
var targetProperties = {
  serial: { type: "string", description: "Target ADB serial. Uses the active selection if omitted." }
};
var appProperties = {
  ...targetProperties,
  package: { type: "string", description: "Installed applicationId. Uses the active selection if omitted." }
};
var diagnosticToolSchemas = [
  { name: "adb_list_devices", description: "List Android devices and their ADB connection state.", inputSchema: { type: "object", properties: targetProperties, additionalProperties: false } },
  { name: "adb_inspect_device", description: "Read the model and Android version of the selected device.", inputSchema: { type: "object", properties: targetProperties, additionalProperties: false } },
  { name: "adb_inspect_app", description: "Check whether an Android package is installed, its PID, and its launcher activity.", inputSchema: { type: "object", properties: appProperties, additionalProperties: false } },
  { name: "adb_logcat", description: "Return a recent logcat snapshot filtered by PID, optional filterspecs (tags), and minimum priority level.", inputSchema: { type: "object", properties: { ...appProperties, lines: { type: "number", description: "Maximum number of lines (capped by logcat_lines)." }, level: { type: "string", description: "Minimum priority level to include (V, D, I, W, E, or F).", enum: ["V", "D", "I", "W", "E", "F"] }, tag: { type: "string", description: 'Exact Android tag to filter (shorthand for tags: ["TAG:V"]).' }, tags: { type: "array", description: 'Device-side logcat filterspecs, e.g. ["MyApp:V","AndroidRuntime:E","*:S"].', items: { type: "string" } }, pidFilter: { type: "boolean", description: "Restrict to the app PID (true by default; set false to view native logs from other processes)." } }, additionalProperties: false } },
  { name: "adb_clear_logcat", description: "Clear the device logcat buffers after confirmation.", inputSchema: { type: "object", properties: targetProperties, additionalProperties: false } },
  { name: "adb_logcat_follow", description: "Start, read, or stop a continuous logcat capture for the selected package. Lines are kept in a bounded buffer.", inputSchema: { type: "object", properties: { ...appProperties, action: { type: "string", description: "Action on the continuous capture.", enum: ["start", "read", "stop"] }, tag: { type: "string", description: "Exact Android tag to filter (start)." }, tags: { type: "array", description: 'Logcat filterspecs (start), e.g. ["MyApp:V","AndroidRuntime:E"].', items: { type: "string" } }, lines: { type: "number", description: "Number of lines to read, maximum 500." } }, required: ["action"], additionalProperties: false } },
  { name: "adb_get_ui_tree", description: "Return a compact projection of the visible UI tree for the foreground app: class, id, text, desc, bounds, and center=(x,y) for clickable nodes. filter (regex) keeps only matching lines.", inputSchema: { type: "object", properties: { ...appProperties, filter: { type: "string", description: "Regular expression applied to each line of the projection." } }, additionalProperties: false } }
];
function requireSerial(args, selectedSerial) {
  const serial = args.serial?.trim() || selectedSerial.trim();
  if (!serial)
    throw new Error("No serial selected. Pass serial or choose a device in the Android ADB panel.");
  return serial;
}
function requirePackage(args, selectedPackage) {
  const packageName = args.package?.trim() || selectedPackage.trim();
  if (!packageName)
    throw new Error("No package selected. Pass package or select an application in the Android ADB panel.");
  if (!/^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)+$/.test(packageName)) {
    throw new Error("Package must be a valid Android applicationId.");
  }
  return packageName;
}
async function clearLogcat(serial, ask, run) {
  const command = `adb -s ${serial} logcat -c`;
  let answer = "";
  try {
    answer = await ask(`Command: ${command}
Target serial: ${serial}
Confirm clearing the logcat buffers?`, ["Yes, clear", "Cancel"]);
  } catch {
    return { ok: false, serial, message: "Action cancelled or confirmation unavailable." };
  }
  if (answer !== "Yes, clear")
    return { ok: false, serial, message: "Action cancelled." };
  const result = await run(["logcat", "-c"], serial);
  if (!result.ok)
    throw new Error(result.error ?? `Failed to clear logcat on ${serial}: ${result.stderr}`);
  return { ok: true, serial, message: "Logcat buffers cleared." };
}
function failureText(result, fallback) {
  const error = result.error || fallback;
  return result.stderr && !error.includes(result.stderr) ? `${error}: ${result.stderr}` : error;
}
function check2(result, serial) {
  if (!result.ok)
    throw new Error(failureText(result, `ADB command failed for ${serial}`));
  return result.stdout.trim();
}
async function inspectAndroidDevice(args, run = (argv, serial) => runAdbDiagnostic(argv, serial), selectedSerial = "") {
  const serial = requireSerial(args, selectedSerial);
  const read = async (property) => check2(await run(["shell", "getprop", property], serial), serial);
  const [model, androidVersion, sdk] = await Promise.all([
    read("ro.product.model"),
    read("ro.build.version.release"),
    read("ro.build.version.sdk")
  ]);
  return { serial, model, androidVersion, sdk };
}
async function inspectAndroidApp(args, run = (argv, serial) => runAdbDiagnostic(argv, serial), selectedSerial = "", selectedPackage = "") {
  const serial = requireSerial(args, selectedSerial);
  const packageName = requirePackage(args, selectedPackage);
  const pathResult = await run(["shell", "cmd", "package", "path", packageName], serial);
  if (!pathResult.ok)
    throw new Error(failureText(pathResult, `Failed to inspect ${packageName}`));
  const installed = pathResult.stdout.trim().startsWith("package:");
  if (!installed)
    return { serial, package: packageName, installed: false, pid: null, launcherActivity: null };
  const [pidResult, activityResult] = await Promise.all([
    run(["shell", "pidof", packageName], serial),
    run(["shell", "cmd", "package", "resolve-activity", "--brief", "-a", "android.intent.action.MAIN", "-c", "android.intent.category.LAUNCHER", packageName], serial)
  ]);
  const pidValue = pidResult.stdout.trim().split(/\s+/)[0] || null;
  const processStopped = pidResult.exitCode === 1 && !pidValue && !pidResult.timedOut;
  if (!pidResult.ok && !processStopped)
    throw new Error(failureText(pidResult, `Failed to resolve PID for ${packageName}`));
  if (!activityResult.ok)
    throw new Error(failureText(activityResult, `Failed to resolve launcher activity for ${packageName}`));
  const activityLines = activityResult.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const launcherActivity = /no activity found/i.test(activityResult.stdout) ? null : activityLines.at(-1) ?? null;
  return { serial, package: packageName, installed, pid: pidValue, launcherActivity };
}
async function listAndroidDevices(options = {}) {
  const result = await listAdbDevices(options);
  if (!result.ok)
    throw new Error(failureText(result, "Failed to list ADB devices."));
  return parseAdbDevices(result.stdout);
}

// src/core/approval.ts
var YES = "Yes, execute";
var YES_SESSION = "Yes, for this session";
var CANCEL = "Cancel";
function approvalKey(serial, packageName) {
  return `${serial}|${packageName}`;
}
async function confirmAction(ask, state, input) {
  const key = approvalKey(input.serial, input.packageName);
  const allowSession = input.allowSession !== false && Boolean(state);
  if (allowSession && state) {
    try {
      if (await state.get() === key)
        return true;
    } catch {}
  }
  const lines = [`Command: ${input.command}`, `Package: ${input.packageName}`, `Target serial: ${input.serial}`, ...input.details ?? [], input.question];
  const options = allowSession ? [YES, YES_SESSION, CANCEL] : [YES, CANCEL];
  let answer = "";
  try {
    answer = await ask(lines.join(`
`), options);
  } catch {
    return false;
  }
  if (answer === YES_SESSION && allowSession && state) {
    try {
      await state.set(key);
    } catch {}
    return true;
  }
  return answer === YES;
}

// src/core/focus.ts
var FOCUS_ARGV = ["shell", "dumpsys", "window"];
var FOCUS_TIMEOUT_MS = 3000;
var patterns2 = [
  /mCurrentFocus=Window\{[^\n]*?\bu\d+\s+([A-Za-z0-9_.]+)\//,
  /mFocusedApp=ActivityRecord\{[^\n]*?\bu\d+\s+([A-Za-z0-9_.]+)\//,
  /topResumedActivity=ActivityRecord\{[^\n]*?\bu\d+\s+([A-Za-z0-9_.]+)\//,
  /\bResumedActivity:\s*ActivityRecord\{[^\n]*?\bu\d+\s+([A-Za-z0-9_.]+)\//
];
function focusedPackage(dump) {
  for (const pattern of patterns2) {
    const match = dump.match(pattern)?.[1];
    if (match)
      return match;
  }
  return;
}

// src/core/ui-tree.ts
function decodeXml(value) {
  return value.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
function shortClass(value) {
  return value.split(".").at(-1) ?? value;
}
function shortResourceId(value) {
  return value.replace(/^.*?:id\//, "").replace(/^.*\//, "");
}
function parseBounds(value) {
  const match = value?.match(/\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/);
  if (!match)
    return null;
  return { x1: Number(match[1]), y1: Number(match[2]), x2: Number(match[3]), y2: Number(match[4]) };
}
function nodeCenter(bounds) {
  return { x: Math.floor((bounds.x1 + bounds.x2) / 2), y: Math.floor((bounds.y1 + bounds.y2) / 2) };
}
function usefulLine(attrs) {
  const values = [];
  if (attrs.class)
    values.push(shortClass(attrs.class));
  if (attrs["resource-id"])
    values.push(`id=${shortResourceId(attrs["resource-id"])}`);
  if (attrs.text)
    values.push(`text=${JSON.stringify(attrs.text)}`);
  if (attrs["content-desc"])
    values.push(`desc=${JSON.stringify(attrs["content-desc"])}`);
  if (attrs.bounds)
    values.push(`bounds=${attrs.bounds}`);
  const bounds = parseBounds(attrs.bounds);
  if (bounds && (attrs.clickable === "true" || attrs.scrollable === "true")) {
    const { x, y } = nodeCenter(bounds);
    values.push(`center=(${x},${y})`);
  }
  for (const flag of ["clickable", "focused", "scrollable", "checked"])
    if (attrs[flag] === "true")
      values.push(flag);
  if (attrs.enabled === "false")
    values.push("disabled");
  return values;
}
function parseUiNodes(xml, packageName) {
  const nodes = [];
  const scope = [];
  let seenTags = 0;
  for (const match of xml.matchAll(/<\/?([A-Za-z_][\w:.-]*)([^<>]*?)\s*\/?>/g)) {
    if (++seenTags > 20000)
      break;
    const whole = match[0];
    if (whole.startsWith("</")) {
      scope.pop();
      continue;
    }
    const attrs = {};
    for (const attr of match[2].matchAll(/([\w:.-]+)\s*=\s*(["'])(.*?)\2/g))
      attrs[attr[1]] = redact(decodeXml(attr[3]));
    const parentInScope = scope.at(-1) ?? true;
    const inScope = parentInScope && (!packageName || !attrs.package || attrs.package === packageName);
    if (inScope && match[1] === "node") {
      nodes.push({
        class: shortClass(attrs.class ?? ""),
        id: shortResourceId(attrs["resource-id"] ?? ""),
        text: attrs.text ?? "",
        desc: attrs["content-desc"] ?? "",
        package: attrs.package ?? "",
        bounds: parseBounds(attrs.bounds),
        clickable: attrs.clickable === "true",
        scrollable: attrs.scrollable === "true",
        enabled: attrs.enabled !== "false",
        checked: attrs.checked === "true"
      });
    }
    if (!whole.endsWith("/>"))
      scope.push(inScope);
  }
  return nodes;
}
function truncateHierarchyLabel(value, maxLen = 32) {
  const singleLine = value.replace(/\s+/g, " ").trim();
  if (singleLine.length <= maxLen)
    return singleLine;
  return `${singleLine.slice(0, maxLen - 1)}\u2026`;
}
function formatHierarchySegment(attrs) {
  const cls = shortClass(attrs.class ?? "") || "Node";
  const id = shortResourceId(attrs["resource-id"] ?? "");
  const text = attrs.text ?? "";
  const desc = attrs["content-desc"] ?? "";
  const clickable = attrs.clickable === "true";
  let label = cls;
  if (id)
    label += `#${id}`;
  if (text) {
    label += `[text=${JSON.stringify(truncateHierarchyLabel(text))}]`;
  } else if (desc) {
    label += `[desc=${JSON.stringify(truncateHierarchyLabel(desc))}]`;
  } else if (clickable) {
    label += "[clickable]";
  }
  const isPlainView = cls === "View" && !id && !text && !desc && !clickable;
  return { label, isPlainView };
}
function buildHierarchyPath(segments) {
  if (segments.length === 0)
    return "";
  let kept = segments;
  if (kept.length > 8) {
    const leaf = kept[kept.length - 1];
    const filteredAncestors = kept.slice(0, -1).filter((seg) => !seg.isPlainView);
    kept = [...filteredAncestors, leaf];
  }
  let labels = kept.map((seg) => seg.label);
  if (labels.length > 8) {
    labels = [...labels.slice(0, 2), "\u2026", ...labels.slice(-5)];
  }
  const joined = redact(labels.join(" > "));
  if (joined.length <= 280)
    return joined;
  return `${joined.slice(0, 279)}\u2026`;
}
function parseUiScreenDimensions(xml) {
  const match = xml.match(/<node\b[^>]*bounds=(["'])(.*?)\1/);
  const bounds = parseBounds(match?.[2]);
  if (!bounds || bounds.x2 <= 0 || bounds.y2 <= 0)
    return null;
  return { width: bounds.x2, height: bounds.y2 };
}
function parseUiHierarchy(xml, packageName) {
  const nodes = [];
  const stack = [];
  let seenTags = 0;
  for (const match of xml.matchAll(/<\/?([A-Za-z_][\w:.-]*)([^<>]*?)\s*\/?>/g)) {
    if (++seenTags > 20000)
      break;
    const whole = match[0];
    if (whole.startsWith("</")) {
      stack.pop();
      continue;
    }
    const attrs = {};
    for (const attr of match[2].matchAll(/([\w:.-]+)\s*=\s*(["'])(.*?)\2/g))
      attrs[attr[1]] = redact(decodeXml(attr[3]));
    const parentInScope = stack.at(-1)?.inScope ?? true;
    const inScope = parentInScope && (!packageName || !attrs.package || attrs.package === packageName);
    const segment = inScope && match[1] === "node" ? formatHierarchySegment(attrs) : null;
    if (segment) {
      const bounds = parseBounds(attrs.bounds);
      if (bounds) {
        const ancestorSegments = stack.map((entry) => entry.segment).filter((entry) => entry !== null);
        nodes.push({
          left: bounds.x1,
          top: bounds.y1,
          right: bounds.x2,
          bottom: bounds.y2,
          text: attrs.text ?? "",
          contentDesc: attrs["content-desc"] ?? "",
          resourceId: shortResourceId(attrs["resource-id"] ?? ""),
          className: shortClass(attrs.class ?? ""),
          clickable: attrs.clickable === "true",
          enabled: attrs.enabled !== "false",
          focused: attrs.focused === "true",
          hierarchyPath: buildHierarchyPath([...ancestorSegments, segment])
        });
      }
    }
    if (!whole.endsWith("/>"))
      stack.push({ inScope, segment });
  }
  return nodes;
}
function fieldMatches(value, wanted, exact) {
  if (wanted === undefined)
    return true;
  if (exact)
    return value === wanted;
  return value.toLowerCase().includes(wanted.toLowerCase());
}
function matchUiNodes(nodes, query) {
  const exact = query.exact === true;
  if (query.text === undefined && query.desc === undefined && query.id === undefined)
    return [];
  return nodes.filter((node) => fieldMatches(node.text, query.text, exact) && fieldMatches(node.desc, query.desc, exact) && fieldMatches(node.id, query.id, exact));
}
function describeNode(node) {
  const parts = [node.class];
  if (node.id)
    parts.push(`id=${node.id}`);
  if (node.text)
    parts.push(`text=${JSON.stringify(node.text)}`);
  if (node.desc)
    parts.push(`desc=${JSON.stringify(node.desc)}`);
  if (node.bounds)
    parts.push(`bounds=[${node.bounds.x1},${node.bounds.y1}][${node.bounds.x2},${node.bounds.y2}]`);
  if (node.clickable)
    parts.push("clickable");
  if (!node.enabled)
    parts.push("disabled");
  return parts.join(" ");
}
function projectUiXmlBounded(xml, outputMaxChars = 8000, packageName) {
  const maxChars = Math.max(0, outputMaxChars);
  const lines = [];
  const displayed = [];
  let used = 0;
  let seenTags = 0;
  let matchedNodes = 0;
  let truncated = false;
  const maxTags = Math.max(64, maxChars * 8);
  for (const match of xml.matchAll(/<\/?([A-Za-z_][\w:.-]*)([^<>]*?)\s*\/?>/g)) {
    if (++seenTags > maxTags || displayed.length >= 512) {
      truncated = true;
      break;
    }
    const whole = match[0];
    const addLabel = (lineIndex, text) => {
      const extra = ` label=${JSON.stringify(text)}`;
      if (used + extra.length <= maxChars) {
        lines[lineIndex] += extra;
        used += extra.length;
      }
    };
    if (whole.startsWith("</")) {
      const closed = displayed.pop();
      if (closed && closed.wantsLabel !== null && displayed.length)
        displayed[displayed.length - 1].siblingWants = closed.wantsLabel;
      continue;
    }
    const attrs = {};
    for (const attr of match[2].matchAll(/([\w:.-]+)\s*=\s*(["'])(.*?)\2/g)) {
      attrs[attr[1]] = redact(decodeXml(attr[3]));
    }
    const parent = displayed.at(-1);
    const parentInScope = parent?.inScope ?? true;
    const inScope = parentInScope && (!packageName || !attrs.package || attrs.package === packageName);
    const values = inScope ? usefulLine(attrs) : [];
    if (packageName && inScope && attrs.package === packageName)
      matchedNodes++;
    const depth = displayed.reduce((count, entry) => count + (entry.shown ? 1 : 0), 0);
    const ownText = attrs.text || attrs["content-desc"] || "";
    if (inScope && ownText) {
      const waiting = [...displayed].reverse().find((entry) => entry.wantsLabel !== null);
      if (waiting && waiting.wantsLabel !== null) {
        addLabel(waiting.wantsLabel, ownText);
        waiting.wantsLabel = null;
      } else if (parent && parent.siblingWants !== null) {
        addLabel(parent.siblingWants, ownText);
        parent.siblingWants = null;
      }
      if (parent)
        parent.lastSiblingText = ownText;
    }
    let lineIndex = null;
    if (values.length) {
      const row = `${"  ".repeat(Math.min(depth, Math.floor(maxChars / 2)))}${values.join(" ")}`;
      const extra = row.length + (lines.length ? 1 : 0);
      if (used + extra > maxChars) {
        truncated = true;
        break;
      }
      lines.push(row);
      lineIndex = lines.length - 1;
      used += extra;
    }
    let wantsLabel = lineIndex !== null && !ownText && (attrs.clickable === "true" || attrs.scrollable === "true") ? lineIndex : null;
    if (wantsLabel !== null && whole.endsWith("/>") && parent?.lastSiblingText) {
      addLabel(wantsLabel, parent.lastSiblingText);
      wantsLabel = null;
    }
    if (!whole.endsWith("/>"))
      displayed.push({ shown: values.length > 0, inScope, wantsLabel, siblingWants: null, lastSiblingText: "" });
    else if (wantsLabel !== null && parent)
      parent.siblingWants = wantsLabel;
  }
  return { tree: lines.join(`
`), truncated, matchedNodes };
}
var SYSTEM_UI_PACKAGES = new Set([
  "android",
  "com.android.systemui",
  "com.android.documentsui",
  "com.google.android.documentsui",
  "com.android.permissioncontroller",
  "com.google.android.permissioncontroller",
  "com.android.intentresolver"
]);
async function checkForeground(packageName, run, allowSystemUi = false) {
  const lock = await run([...FOCUS_ARGV], FOCUS_TIMEOUT_MS);
  if (!lock.ok)
    return { ok: false, message: lock.timedOut ? "Screen state check timed out." : `Failed to check screen state: ${redact(lock.stderr).slice(0, 500)}` };
  if (/mDreamingLockscreen\s*=\s*true|isStatusBarKeyguard\s*=\s*true|mKeyguardShowing\s*=\s*true/i.test(lock.stdout)) {
    return { ok: false, message: "Android screen is locked; unlock it to inspect the UI." };
  }
  if (/mScreenOn\s*=\s*false|mAwake\s*=\s*false|mDisplayState\s*=\s*OFF/i.test(lock.stdout)) {
    return { ok: false, message: "Android screen is off; wake it up to inspect the UI." };
  }
  const focused = focusedPackage(lock.stdout) ?? "";
  if (focused === packageName)
    return { ok: true, focused, viaSystemUi: false };
  if (allowSystemUi && SYSTEM_UI_PACKAGES.has(focused))
    return { ok: true, focused, viaSystemUi: true };
  return { ok: false, focused, message: `App ${packageName} is not in the foreground (focused: ${focused || "unknown"}); action refused.` };
}
async function captureUiXml(packageName, run, allowSystemUi = false) {
  const screen = await checkForeground(packageName, run, allowSystemUi);
  if (!screen.ok)
    return screen;
  const capture = await run(["exec-out", "uiautomator", "dump", "/dev/tty"], 5000);
  if (!capture.ok) {
    const detail = redact(capture.stderr || capture.stdout || capture.error || "").slice(0, 500);
    if (/flag_secure|secure window/i.test(detail))
      return { ok: false, message: "A FLAG_SECURE window prevents UI inspection." };
    return { ok: false, message: capture.timedOut ? "UI capture timed out after 5 seconds." : `UI capture failed: ${detail || "unknown ADB error"}` };
  }
  if (!/<(?:hierarchy|node)\b/.test(capture.stdout))
    return { ok: false, message: "UI capture contains no readable tree; screen may be off or protected by FLAG_SECURE." };
  return { ok: true, xml: capture.stdout, focused: screen.focused, viaSystemUi: screen.viaSystemUi, truncated: Boolean(capture.isStdoutTruncated) };
}
async function getUiTree(serial, packageName, outputMaxChars = 8000, run = async (argv, timeoutMs) => runAdb(argv, serial, { timeoutMs, outputMaxChars: 4 * 1024 * 1024 }), filter = "") {
  const capture = await captureUiXml(packageName, run);
  if (!capture.ok)
    return { ok: false, message: capture.message.replace("action refused", "no UI capture was returned") };
  const projection = projectUiXmlBounded(capture.xml, filter ? outputMaxChars * 4 : outputMaxChars, packageName);
  if (projection.matchedNodes === 0)
    return { ok: false, message: `No UI node attributed to ${packageName}; capture refused.` };
  if (!filter)
    return { ok: true, serial, package: packageName, tree: projection.tree, partial: projection.truncated || capture.truncated };
  let regex;
  try {
    regex = new RegExp(filter, "i");
  } catch {
    return { ok: false, message: `Invalid filter: ${filter}` };
  }
  const kept = projection.tree.split(`
`).filter((line) => regex.test(line));
  const tree = kept.join(`
`).slice(0, outputMaxChars);
  return { ok: true, serial, package: packageName, tree, partial: projection.truncated || capture.truncated || tree.length < kept.join(`
`).length, filtered: kept.length };
}

// src/core/interactions.ts
var allowSystemUi = { allowSystemUi: { type: "boolean", description: "Also allow a system window opened by the app (file picker, permission dialog). Requires confirmation every time." } };
var interactionToolSchemas = [
  { name: "adb_capture_screen", description: "Capture the foreground target app screen to a local PNG file, plus a scaled-down preview (scale, 0.4 by default) when ImageMagick is installed. Read the returned path with Read to view the image.", inputSchema: { type: "object", properties: { serial: { type: "string", description: "Target ADB serial." }, package: { type: "string", description: "Expected foreground applicationId." }, scale: { type: "number", description: "Preview scale factor, 0.1 to 1 (1 = no scaled preview)." }, ...allowSystemUi }, additionalProperties: false } },
  { name: "adb_tap", description: "Call only when explicitly requested by the user. Tap at the given screen coordinates only if the target package is in the foreground; asks for confirmation (session approval supported). Prefer adb_tap_element when the node has text or an id.", inputSchema: { type: "object", properties: { serial: { type: "string", description: "Target ADB serial." }, package: { type: "string", description: "Expected foreground applicationId." }, x: { type: "number", description: "Horizontal coordinate in pixels." }, y: { type: "number", description: "Vertical coordinate in pixels." }, ...allowSystemUi }, required: ["x", "y"], additionalProperties: false } },
  { name: "adb_input_text", description: "Call only when explicitly requested by the user. Type text into the focused field of the foreground target app; asks for confirmation (session approval supported). Printable ASCII only, or set transliterate=true to convert accents.", inputSchema: { type: "object", properties: { serial: { type: "string", description: "Target ADB serial." }, package: { type: "string", description: "Installed applicationId." }, text: { type: "string", description: "Text to type (max 500 characters)." }, transliterate: { type: "boolean", description: "Convert accented letters to ASCII (\xE9\u2192e, \u0153\u2192oe) instead of rejecting." }, ...allowSystemUi }, required: ["text"], additionalProperties: false } },
  { name: "adb_read_app_file", description: "Read a private text file via run-as under files/, cache/, databases/, or shared_prefs/; asks for confirmation before reading. For a binary file or SQLite database, use adb_pull_app_file.", inputSchema: { type: "object", properties: { serial: { type: "string", description: "Target ADB serial." }, package: { type: "string", description: "Installed applicationId." }, path: { type: "string", description: "Relative path under files/, cache/, databases/, or shared_prefs/." } }, required: ["path"], additionalProperties: false } }
];
function shellQuote(value) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}
var LIGATURES = { "\u0153": "oe", "\u0152": "OE", "\xE6": "ae", "\xC6": "AE", "\xDF": "ss", "\u2019": "'", "\u2018": "'", "\u201C": '"', "\u201D": '"', "\u2026": "...", "\u2013": "-", "\u2014": "-", "\u20AC": "EUR" };
function transliterate(text) {
  return text.replace(/[\u0153\u0152\u00E6\u00C6\u00DF\u2019\u2018\u201C\u201D\u2026\u2013\u2014\u20AC]/g, (char) => LIGATURES[char] ?? char).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function encodeAdbInputText(raw) {
  const ascii = transliterate(raw).replace(/[^\x20-\x7e]/g, "");
  if (!ascii)
    return null;
  const encoded = ascii.replaceAll("%", "%25").replaceAll(" ", "%s");
  return shellQuote(encoded);
}
async function runInteraction(name, args, serial, selectedPackage, deps) {
  const packageName = requirePackage(args, selectedPackage);
  const failure = (message) => ({ tool: name, ok: false, serial, package: packageName, message });
  const focusRun = deps.focusRun ?? deps.run;
  const foreground = () => checkForeground(packageName, (argv) => focusRun(argv, serial), args.allowSystemUi === true);
  if (name === "adb_capture_screen") {
    const screen = await foreground();
    if (!screen.ok)
      return failure(screen.message.replace("action refused", "capture refused"));
    const scale = typeof args.scale === "number" && Number.isFinite(args.scale) ? Math.min(1, Math.max(0.1, args.scale)) : 0.4;
    const percent = String(Math.round(scale * 100));
    const script = 'umask 077; dir=${TMPDIR:-/tmp}; case "$dir" in /*) ;; *) dir=/tmp ;; esac; dir=$(mktemp -d "$dir/android-adb-XXXXXX") || exit 1; path="$dir/screen.png"; "$1" -s "$2" exec-out screencap -p > "$path" || { rm -rf -- "$dir"; exit 1; }; bytes=$(wc -c < "$path") || { rm -rf -- "$dir"; exit 1; }; if [ "$bytes" -gt 8388608 ]; then rm -rf -- "$dir"; exit 2; fi; preview=""; if [ "$3" != "100" ]; then if command -v magick >/dev/null 2>&1; then magick "$path" -resize "$3%" "$dir/screen-small.png" 2>/dev/null && preview="$dir/screen-small.png"; elif command -v convert >/dev/null 2>&1; then convert "$path" -resize "$3%" "$dir/screen-small.png" 2>/dev/null && preview="$dir/screen-small.png"; fi; fi; printf "%s\\n%s\\n%s\\n" "$path" "$bytes" "$preview"';
    const argv = ["sh", "-c", script, "android-adb-capture", deps.adbPath ?? "adb", serial, percent];
    const output = await deps.processRun(argv, { timeoutMs: 15000 });
    if ((output.exitCode ?? output.code) !== 0 || output.isStdoutTruncated)
      return failure("Screen capture failed or output was truncated.");
    const [path, bytesValue, preview] = (output.stdout ?? "").split(/\r?\n/);
    const bytes = Number(bytesValue);
    if (!path || !path.startsWith("/") || !Number.isSafeInteger(bytes) || bytes < 8 || bytes > 8 * 1024 * 1024)
      return failure("PNG capture missing, invalid, or larger than 8 MiB.");
    const previewPath = preview && preview.startsWith("/") ? preview : undefined;
    return { tool: name, ok: true, serial, package: packageName, message: previewPath ? `PNG capture saved; read ${previewPath} (scaled to ${percent}%) or the full file with Read.` : "PNG capture saved locally; read the file with Read to view it.", path, bytes, ...previewPath ? { previewPath } : {}, focused: screen.focused, complete: true };
  }
  if (name === "adb_tap") {
    const { x, y } = args;
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || x > 16384 || y < 0 || y > 16384)
      return failure("x and y must be integers between 0 and 16384.");
    const screen = await foreground();
    if (!screen.ok)
      return failure(screen.message.replace("action refused", "tap refused"));
    const command = `adb -s ${serial} shell input tap ${x} ${y}`;
    if (!await confirmAction(deps.ask, deps.approval, { command, serial, packageName, allowSession: !screen.viaSystemUi, details: screen.viaSystemUi ? [`System window: ${screen.focused}`] : [], question: "Confirm this tap?" }))
      return failure("Action cancelled or confirmation unavailable.");
    const recheck = await foreground();
    if (!recheck.ok || recheck.focused !== screen.focused)
      return failure("Focus changed after confirmation; tap refused.");
    const result = await deps.run(["shell", "input", "tap", String(x), String(y)], serial);
    return result.ok ? { tool: name, ok: true, serial, package: packageName, message: `Tap performed at (${x}, ${y}).` } : failure(`Tap failed: ${redact(result.stderr || result.error || "ADB error").slice(0, 500)}`);
  }
  if (name === "adb_input_text") {
    let text = args.text;
    if (typeof text !== "string" || text.length < 1 || text.length > 500)
      return failure("Text must be between 1 and 500 characters.");
    if (args.transliterate === true)
      text = transliterate(text);
    if (!/^[\x20-\x7e]+$/.test(text))
      return failure("Text must be printable ASCII (Android input text does not support accents): pass transliterate=true to convert \xE9\u2192e, \u0153\u2192oe.");
    const screen = await foreground();
    if (!screen.ok)
      return failure(screen.message.replace("action refused", "input refused"));
    const encoded = text.replaceAll("%", "%25").replaceAll(" ", "%s");
    const command = `adb -s ${serial} shell input text ${shellQuote(encoded)}`;
    if (!await confirmAction(deps.ask, deps.approval, { command, serial, packageName, allowSession: !screen.viaSystemUi, details: [`Text: ${JSON.stringify(text)}`], question: "Confirm this text input?" }))
      return failure("Action cancelled or confirmation unavailable.");
    const recheck = await foreground();
    if (!recheck.ok || recheck.focused !== screen.focused)
      return failure("Focus changed after confirmation; input refused.");
    const result = await deps.run(["shell", "input", "text", shellQuote(encoded)], serial);
    return result.ok ? { tool: name, ok: true, serial, package: packageName, message: "Text entered." } : failure(`Text input failed: ${redact(result.stderr || result.error || "ADB error").slice(0, 500)}`);
  }
  if (name === "adb_read_app_file") {
    const path = args.path;
    if (typeof path !== "string" || path.length > 240 || path.startsWith("/") || path.includes("..") || !/^(?:files|cache|databases|shared_prefs)\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(path))
      return failure("Path must stay under files/, cache/, databases/, or shared_prefs/ without traversal.");
    const command = `adb -s ${serial} shell run-as ${packageName} cat ${path}`;
    if (!await confirmAction(deps.ask, undefined, { command, serial, packageName, allowSession: false, question: "Confirm reading this private file?" }))
      return failure("Read cancelled or confirmation unavailable.");
    const result = await deps.run(["shell", "run-as", packageName, "cat", shellQuote(path)], serial);
    if (!result.ok)
      return failure(`run-as failed: ${redact(result.stderr || result.error || "ADB error").slice(0, 500)}`);
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(result.stdout))
      return failure("File appears to be binary; use adb_pull_app_file and inspect with a local tool (sqlite3, Read).");
    const limit = Math.max(1, deps.outputMaxChars ?? 8000);
    const clean = redact(result.stdout);
    return { tool: name, ok: true, serial, package: packageName, message: "File read via run-as.", stdout: clean.slice(0, limit), complete: clean.length <= limit && !result.isStdoutTruncated };
  }
  return failure(`Unknown tool: ${name}`);
}

// src/core/waits.ts
var pendingWaits = new Map;
var MAX_PENDING = 64;
function waitKey(parts) {
  return parts.map((part) => JSON.stringify(part ?? null)).join("|");
}
function beginWait(key, now) {
  const startedAt = pendingWaits.get(key) ?? now;
  if (!pendingWaits.has(key)) {
    if (pendingWaits.size >= MAX_PENDING)
      pendingWaits.delete(pendingWaits.keys().next().value);
    pendingWaits.set(key, startedAt);
  }
  return { key, startedAt };
}
function endWait(ticket) {
  pendingWaits.delete(ticket.key);
}
function totalElapsed(ticket, now) {
  return Math.max(0, now - ticket.startedAt);
}
function waitFields(ticket, now, elapsedThisCallMs, pending) {
  return { elapsedMs: elapsedThisCallMs, totalElapsedMs: totalElapsed(ticket, now), startedAtEpochMs: ticket.startedAt, pending };
}

// src/core/ui-actions.ts
var targetProps = {
  serial: { type: "string", description: "Target ADB serial." },
  package: { type: "string", description: "Expected foreground applicationId." }
};
var queryProps = {
  text: { type: "string", description: "Node text (case-insensitive substring; set exact=true for exact match)." },
  desc: { type: "string", description: "Node content-desc." },
  id: { type: "string", description: "Node resource-id without the package:id/ prefix." },
  exact: { type: "boolean", description: "Exact match instead of substring match." }
};
var systemUiProp = {
  allowSystemUi: { type: "boolean", description: "Also allow a system window opened by the app (file picker, permission dialog). Requires confirmation every time." }
};
var KEY_CODES = {
  BACK: 4,
  HOME: 3,
  MENU: 82,
  ESCAPE: 111,
  ENTER: 66,
  TAB: 61,
  DEL: 67,
  FORWARD_DEL: 112,
  WAKEUP: 224,
  APP_SWITCH: 187,
  SPACE: 62,
  DPAD_UP: 19,
  DPAD_DOWN: 20,
  DPAD_LEFT: 21,
  DPAD_RIGHT: 22,
  DPAD_CENTER: 23,
  MOVE_HOME: 122,
  MOVE_END: 123,
  PAGE_UP: 92,
  PAGE_DOWN: 93
};
var GLOBAL_KEYS = new Set(["HOME", "WAKEUP", "APP_SWITCH"]);
var uiActionToolSchemas = [
  {
    name: "adb_tap_element",
    description: "Call only when explicitly requested by the user. Find a UI node in the foreground app by text, content-desc, or resource-id, and tap its center. Replaces reading the tree + computing coordinates. Asks for confirmation (session approval supported).",
    inputSchema: { type: "object", properties: { ...targetProps, ...queryProps, index: { type: "number", description: "0-based index of the node to tap if multiple match (0 by default)." }, force: { type: "boolean", description: "Tap even if the node is smaller than 24 px (otherwise refused as an animation or screen edge)." }, ...systemUiProp }, additionalProperties: false }
  },
  {
    name: "adb_wait_for",
    description: "Wait until a UI node (text, content-desc, or resource-id) appears in the foreground app, or disappears with gone=true. Read-only. A single call waits at most 8 s: if the result has pending=true, call the tool again; timeoutMs bounds the total elapsed time (60 s max).",
    inputSchema: { type: "object", properties: { ...targetProps, ...queryProps, gone: { type: "boolean", description: "Wait for disappearance instead of appearance (seenBefore indicates whether the node was seen before disappearing)." }, timeoutMs: { type: "number", description: "Maximum timeout in milliseconds (60000 max, 15000 default)." }, intervalMs: { type: "number", description: "Interval between polls in milliseconds (500 min, 1000 default)." } }, additionalProperties: false }
  },
  {
    name: "adb_key",
    description: `Call only when explicitly requested by the user. Send a key event among ${Object.keys(KEY_CODES).join(", ")}. BACK closes the keyboard and menus; ESCAPE only acts on a field or dialog listening for it. HOME, WAKEUP, and APP_SWITCH do not require foreground focus. Asks for confirmation (session approval supported).`,
    inputSchema: { type: "object", properties: { ...targetProps, key: { type: "string", description: "Key name.", enum: Object.keys(KEY_CODES) }, ...systemUiProp }, required: ["key"], additionalProperties: false }
  },
  {
    name: "adb_swipe",
    description: "Call only when explicitly requested by the user. Swipe in the foreground app: direction = finger movement direction (up scrolls content downward to read further) and distance as a screen fraction, or explicit pixel coordinates. Asks for confirmation (session approval supported).",
    inputSchema: { type: "object", properties: { ...targetProps, direction: { type: "string", description: "Finger swipe direction: up moves finger upward so content scrolls down.", enum: ["up", "down", "left", "right"] }, distance: { type: "number", description: "Fraction of the screen to traverse (0.1 to 0.9, 0.5 default)." }, durationMs: { type: "number", description: "Gesture duration (100 to 2000 ms, 300 default)." }, x1: { type: "number", description: "Explicit start X coordinate (pixels)." }, y1: { type: "number", description: "Explicit start Y coordinate (pixels)." }, x2: { type: "number", description: "Explicit end X coordinate (pixels)." }, y2: { type: "number", description: "Explicit end Y coordinate (pixels)." } }, additionalProperties: false }
  }
];
var SLEEP_BUDGET_MS = 8000;
var MIN_TARGET_PX = 24;
function str(value) {
  return typeof value === "string" && value.length ? value : undefined;
}
function num(value, fallback, min, max) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed))
    return fallback;
  return Math.min(max, Math.max(min, parsed));
}
function queryOf(args) {
  return { text: str(args.text), desc: str(args.desc), id: str(args.id), exact: args.exact === true };
}
function queryText(query) {
  return [query.text !== undefined ? `text=${JSON.stringify(query.text)}` : "", query.desc !== undefined ? `desc=${JSON.stringify(query.desc)}` : "", query.id !== undefined ? `id=${query.id}` : ""].filter(Boolean).join(" ") + (query.exact ? " (exact)" : "");
}
async function findNodes(packageName, query, deps, allowSystemUi) {
  const capture = await captureUiXml(packageName, deps.uiRun, allowSystemUi);
  if (!capture.ok)
    return capture;
  const scope = capture.viaSystemUi ? capture.focused : packageName;
  const nodes = parseUiNodes(capture.xml, scope);
  return { ok: true, nodes, matches: matchUiNodes(nodes, query), focused: capture.focused, viaSystemUi: capture.viaSystemUi };
}
async function runUiAction(name, args, serial, selectedPackage, deps) {
  const packageName = requirePackage({ package: str(args.package) }, selectedPackage);
  const failure = (message, extra = {}) => ({ tool: name, ok: false, serial, package: packageName, message, ...extra });
  const allowSystemUi = args.allowSystemUi === true;
  if (name === "adb_tap_element") {
    const query = queryOf(args);
    if (query.text === undefined && query.desc === undefined && query.id === undefined)
      return failure("Provide at least one of text, desc, or id.");
    const found = await findNodes(packageName, query, deps, allowSystemUi);
    if (!found.ok)
      return failure(found.message);
    const index = num(args.index, 0, 0, 999);
    const target = found.matches[index];
    if (!target) {
      const pool = found.viaSystemUi ? found.nodes.filter((node) => node.clickable && /Button|Edit|Switch|Check|Tab|Radio|Spinner|ImageView/i.test(node.class) && (node.text || node.desc)) : found.nodes.filter((node) => node.text || node.desc);
      const sample = pool.slice(0, found.viaSystemUi ? 10 : 25).map(describeNode);
      return failure(found.matches.length ? `Only ${found.matches.length} node(s) matched ${queryText(query)}, index ${index} out of range.` : `No node matched ${queryText(query)}.`, { candidates: sample });
    }
    if (!target.bounds)
      return failure(`Node ${describeNode(target)} has no bounds.`);
    if (!target.enabled)
      return failure(`Node ${describeNode(target)} is disabled.`);
    const width = target.bounds.x2 - target.bounds.x1;
    const height = target.bounds.y2 - target.bounds.y1;
    if ((width < MIN_TARGET_PX || height < MIN_TARGET_PX) && args.force !== true) {
      return failure(`Node ${describeNode(target)} is only ${width}\xD7${height} px: animation in progress or screen edge. Re-read the UI tree in a moment, or pass force=true.`, { tiny: true });
    }
    const { x, y } = nodeCenter(target.bounds);
    const command = `adb -s ${serial} shell input tap ${x} ${y}`;
    const confirmed = await confirmAction(deps.ask, deps.approval, {
      command,
      serial,
      packageName,
      allowSession: !found.viaSystemUi,
      details: [`Node: ${describeNode(target)}${found.viaSystemUi ? ` (system window ${found.focused})` : ""}`, found.matches.length > 1 ? `${found.matches.length} nodes match, using index ${index}` : ""].filter(Boolean),
      question: "Confirm this tap?"
    });
    if (!confirmed)
      return failure("Action cancelled or confirmation unavailable.");
    const recheck = await checkForeground(packageName, deps.uiRun, allowSystemUi);
    if (!recheck.ok || recheck.focused !== found.focused)
      return failure(`Focus changed after confirmation (${recheck.ok ? recheck.focused : recheck.message}); tap refused.`);
    const result = await deps.run(["shell", "input", "tap", String(x), String(y)], serial);
    if (!result.ok)
      return failure(`Tap failed: ${redact(result.stderr || result.error || "ADB error").slice(0, 500)}`);
    return { tool: name, ok: true, serial, package: packageName, message: `Tapped ${describeNode(target)} at (${x}, ${y}).`, x, y, node: describeNode(target), matches: found.matches.length };
  }
  if (name === "adb_wait_for") {
    const query = queryOf(args);
    if (query.text === undefined && query.desc === undefined && query.id === undefined)
      return failure("Provide at least one of text, desc, or id.");
    const gone = args.gone === true;
    const timeoutMs = num(args.timeoutMs, 15000, 500, 60000);
    const intervalMs = num(args.intervalMs, 1000, 500, 1e4);
    const sleepBudget = Math.max(500, deps.sleepBudgetMs ?? SLEEP_BUDGET_MS);
    const now = deps.now ?? (() => Date.now());
    const ticket = beginWait(waitKey(["wait_for", serial, packageName, query, gone]), now());
    let elapsed = 0;
    let slept = 0;
    let lastMessage = "";
    let polls = 0;
    let seenBefore = false;
    while (true) {
      polls++;
      const found = await findNodes(packageName, query, deps, allowSystemUi);
      if (found.ok) {
        const present = found.matches.length > 0;
        if (present)
          seenBefore = true;
        if (present !== gone) {
          endWait(ticket);
          const total = totalElapsed(ticket, now());
          return { tool: name, ok: true, serial, package: packageName, message: gone ? `${queryText(query)} disappeared after ${total} ms${seenBefore ? "" : " (never seen while waiting)"}.` : `${queryText(query)} present after ${total} ms.`, ...waitFields(ticket, now(), elapsed, false), polls, seenBefore, matches: found.matches.slice(0, 5).map(describeNode) };
        }
        lastMessage = present ? `${found.matches.length} node(s) still present` : "no matching node";
      } else {
        lastMessage = found.message;
      }
      if (totalElapsed(ticket, now()) + intervalMs > timeoutMs)
        break;
      if (slept + intervalMs > sleepBudget) {
        return { tool: name, ok: true, serial, package: packageName, message: `Still waiting for ${queryText(query)} after ${totalElapsed(ticket, now())} ms total (${lastMessage}). Call adb_wait_for again with the same arguments to continue.`, ...waitFields(ticket, now(), elapsed, true), polls, seenBefore, found: false };
      }
      await deps.sleep(intervalMs);
      slept += intervalMs;
      elapsed += intervalMs;
    }
    endWait(ticket);
    return failure(`Timed out after ${timeoutMs} ms waiting for ${queryText(query)} (${lastMessage}).`, { ...waitFields(ticket, now(), elapsed, false), polls, timedOut: true, seenBefore });
  }
  if (name === "adb_key") {
    const key = String(args.key ?? "").toUpperCase();
    const code = KEY_CODES[key];
    if (code === undefined)
      return failure(`Unknown key: ${key}. Valid keys: ${Object.keys(KEY_CODES).join(", ")}.`);
    const global = GLOBAL_KEYS.has(key);
    let focused = "";
    if (!global) {
      const screen = await checkForeground(packageName, deps.uiRun, allowSystemUi);
      if (!screen.ok)
        return failure(screen.message);
      focused = screen.focused;
    }
    const command = `adb -s ${serial} shell input keyevent ${code}`;
    const confirmed = await confirmAction(deps.ask, deps.approval, { command, serial, packageName, allowSession: !allowSystemUi || global, details: [`Key: ${key}`], question: "Confirm this key event?" });
    if (!confirmed)
      return failure("Action cancelled or confirmation unavailable.");
    if (!global) {
      const recheck = await checkForeground(packageName, deps.uiRun, allowSystemUi);
      if (!recheck.ok || recheck.focused !== focused)
        return failure("Focus changed after confirmation; key event refused.");
    }
    const result = await deps.run(["shell", "input", "keyevent", String(code)], serial);
    if (!result.ok)
      return failure(`Key event failed: ${redact(result.stderr || result.error || "ADB error").slice(0, 500)}`);
    return { tool: name, ok: true, serial, package: packageName, message: `Sent key ${key} (${code}).`, key, code };
  }
  if (name === "adb_swipe") {
    const explicit = [args.x1, args.y1, args.x2, args.y2].every((value) => Number.isFinite(Number(value)) && value !== undefined && value !== null);
    const durationMs = Math.floor(num(args.durationMs, 300, 100, 2000));
    let points;
    if (explicit) {
      points = [args.x1, args.y1, args.x2, args.y2].map((value) => Math.floor(num(value, 0, 0, 16384)));
    } else {
      const direction = String(args.direction ?? "");
      if (!["up", "down", "left", "right"].includes(direction))
        return failure("Provide direction (up, down, left, right) or x1, y1, x2, y2.");
      const size = await deps.run(["shell", "wm", "size"], serial);
      const match = size.stdout.match(/Override size:\s*(\d+)x(\d+)/) ?? size.stdout.match(/Physical size:\s*(\d+)x(\d+)/);
      if (!size.ok || !match)
        return failure("Failed to read screen size (wm size).");
      const width = Number(match[1]);
      const height = Number(match[2]);
      const distance = num(args.distance, 0.5, 0.1, 0.9);
      const cx = Math.floor(width / 2);
      const cy = Math.floor(height / 2);
      const dx = Math.floor(width * distance / 2);
      const dy = Math.floor(height * distance / 2);
      points = direction === "up" ? [cx, cy + dy, cx, cy - dy] : direction === "down" ? [cx, cy - dy, cx, cy + dy] : direction === "left" ? [cx + dx, cy, cx - dx, cy] : [cx - dx, cy, cx + dx, cy];
    }
    const screen = await checkForeground(packageName, deps.uiRun, allowSystemUi);
    if (!screen.ok)
      return failure(screen.message);
    const command = `adb -s ${serial} shell input swipe ${points.join(" ")} ${durationMs}`;
    const confirmed = await confirmAction(deps.ask, deps.approval, { command, serial, packageName, allowSession: !screen.viaSystemUi, question: "Confirm this swipe?" });
    if (!confirmed)
      return failure("Action cancelled or confirmation unavailable.");
    const recheck = await checkForeground(packageName, deps.uiRun, allowSystemUi);
    if (!recheck.ok || recheck.focused !== screen.focused)
      return failure("Focus changed after confirmation; swipe refused.");
    const result = await deps.run(["shell", "input", "swipe", ...points.map(String), String(durationMs)], serial);
    if (!result.ok)
      return failure(`Swipe failed: ${redact(result.stderr || result.error || "ADB error").slice(0, 500)}`);
    return { tool: name, ok: true, serial, package: packageName, message: `Swiped ${points.slice(0, 2).join(",")} \u2192 ${points.slice(2).join(",")} in ${durationMs} ms.`, points, durationMs };
  }
  return failure(`Unknown tool: ${name}`);
}

// src/mcp/resources.ts
import { readFile } from "fs/promises";
import { dirname, join, resolve } from "path";
import { fileURLToPath } from "url";
var APP_RESOURCE_URI = "ui://android-adb/app.html";
var APP_RESOURCE_MIME = "text/html;profile=mcp-app";
var WS_BOOTSTRAP_PLACEHOLDER = "<!--__ADB_WS_BOOTSTRAP__-->";
var FALLBACK_APP_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Android ADB</title>
  ${WS_BOOTSTRAP_PLACEHOLDER}
</head>
<body>
  <div id="app">Android ADB panel bundle not built yet.</div>
</body>
</html>
`;
function candidateHtmlPaths(configuredPath) {
  const candidates = [];
  if (configuredPath && configuredPath.trim()) {
    candidates.push(resolve(configuredPath.trim()));
  }
  const moduleDir = dirname(fileURLToPath(import.meta.url));
  candidates.push(join(moduleDir, "app.html"), resolve(moduleDir, "../dist/app.html"), resolve(moduleDir, "../../dist/app.html"), resolve(process.cwd(), "dist/app.html"));
  return [...new Set(candidates)];
}
async function loadAppHtmlTemplate(configuredPath, readHtml) {
  for (const candidate of candidateHtmlPaths(configuredPath)) {
    try {
      const content = await readHtml(candidate);
      if (content && content.trim().length > 0) {
        return content;
      }
    } catch {}
  }
  return FALLBACK_APP_HTML;
}
function buildWsBootstrapScript(config) {
  const safeJson = JSON.stringify(config).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return `<script>window.__ADB_WS_CONFIG__ = ${safeJson};</script>`;
}
function injectWsBootstrapHtml(template, config) {
  const scriptTag = buildWsBootstrapScript(config);
  if (template.includes(WS_BOOTSTRAP_PLACEHOLDER)) {
    return template.replace(WS_BOOTSTRAP_PLACEHOLDER, () => scriptTag);
  }
  const headCloseIdx = template.search(/<\/head>/i);
  if (headCloseIdx !== -1) {
    return `${template.slice(0, headCloseIdx)}${scriptTag}
${template.slice(headCloseIdx)}`;
  }
  return `${scriptTag}
${template}`;
}
function createResourceRegistry(options) {
  const readHtml = options.readHtml ?? ((filePath) => readFile(filePath, "utf8"));
  const buildUiMeta = () => ({
    ui: {
      csp: {
        connectDomains: [options.wsServer.connectOrigin]
      }
    }
  });
  return {
    listResources() {
      return {
        resources: [
          {
            uri: APP_RESOURCE_URI,
            name: "Android ADB Panel",
            title: "Android ADB",
            description: "Interactive Android ADB side panel for devices, live screen streaming, and live logcat.",
            mimeType: APP_RESOURCE_MIME,
            _meta: buildUiMeta()
          }
        ]
      };
    },
    async readResource(uri) {
      if (uri !== APP_RESOURCE_URI) {
        throw new Error(`Unknown resource URI: ${uri}`);
      }
      const template = await loadAppHtmlTemplate(options.appHtmlPath, readHtml);
      const html = injectWsBootstrapHtml(template, {
        wsUrl: options.wsServer.wsUrl,
        connectOrigin: options.wsServer.connectOrigin,
        token: options.wsServer.token
      });
      return {
        contents: [
          {
            uri: APP_RESOURCE_URI,
            mimeType: APP_RESOURCE_MIME,
            text: html,
            _meta: buildUiMeta()
          }
        ]
      };
    }
  };
}

// src/mcp/tools.ts
import { chmod, mkdtemp, rm, writeFile as writeFile2 } from "fs/promises";
import { tmpdir } from "os";
import { dirname as dirname2, join as join5 } from "path";

// src/core/app-files.ts
var targetProps2 = {
  serial: { type: "string", description: "Target ADB serial." },
  package: { type: "string", description: "Installed applicationId (debuggable)." }
};
var APP_PATH_PATTERN = /^(?:files|cache|databases|shared_prefs|no_backup|code_cache)(?:\/[A-Za-z0-9_.\- ]+)*$/;
var MAX_PULL_BYTES = 64 * 1024 * 1024;
var appFileToolSchemas = [
  {
    name: "adb_pull_app_file",
    description: "Copy a private app file (via run-as) into a local temporary directory, including binary files. For an SQLite database, also pulls -wal and -shm sidecars (sqliteSidecars). Returns local file paths for inspection with sqlite3 or Read on the host. Asks for confirmation (session approval supported).",
    inputSchema: { type: "object", properties: { ...targetProps2, path: { type: "string", description: "Relative path under files/, cache/, databases/, shared_prefs/, no_backup/, or code_cache/." }, sqliteSidecars: { type: "boolean", description: "Also pull <path>-wal and <path>-shm if they exist (true by default)." }, maxBytes: { type: "number", description: `Maximum size per file (${MAX_PULL_BYTES} by default).` } }, required: ["path"], additionalProperties: false }
  },
  {
    name: "adb_list_app_files",
    description: "List a private app directory via run-as (ls -la) with bounded output. Read-only.",
    inputSchema: { type: "object", properties: { ...targetProps2, dir: { type: "string", description: "Relative directory (files, databases, files/models, etc.). Defaults to files." } }, additionalProperties: false }
  },
  {
    name: "adb_app_process",
    description: "Read app process status: PID, RSS, and threads from /proc, total PSS from dumpsys meminfo, and free /data space. Read-only.",
    inputSchema: { type: "object", properties: { ...targetProps2 }, additionalProperties: false }
  }
];
function shellQuote2(value) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}
function validAppPath(path) {
  return typeof path === "string" && path.length <= 240 && !path.includes("..") && APP_PATH_PATTERN.test(path);
}
async function remoteSize(path, serial, packageName, run) {
  const result = await run(["shell", "run-as", packageName, "stat", "-c", "%s", shellQuote2(path)], serial);
  if (!result.ok)
    return null;
  const size = Number(result.stdout.trim().split(/\s+/)[0]);
  return Number.isFinite(size) ? size : null;
}
async function runAppFileTool(name, args, serial, selectedPackage, deps) {
  const packageName = requirePackage({ package: typeof args.package === "string" ? args.package : undefined }, selectedPackage);
  const failure = (message, extra = {}) => ({ tool: name, ok: false, serial, package: packageName, message, ...extra });
  const limit = Math.max(1, deps.outputMaxChars ?? 8000);
  if (name === "adb_pull_app_file") {
    const path = args.path;
    if (!validAppPath(path))
      return failure("Path must stay under files/, cache/, databases/, shared_prefs/, no_backup/, or code_cache/ without traversal.");
    const maxBytes = Math.min(MAX_PULL_BYTES, Math.max(1, Number(args.maxBytes) || MAX_PULL_BYTES));
    const sidecars = args.sqliteSidecars !== false && /\.(?:db|sqlite|sqlite3)$/.test(path);
    const wanted = [path, ...sidecars ? [`${path}-wal`, `${path}-shm`] : []];
    const sizes = await Promise.all(wanted.map((remote) => remoteSize(remote, serial, packageName, deps.run)));
    if (sizes[0] === null)
      return failure(`File not found or unreadable via run-as: ${path}. The app must be debuggable.`);
    const files = wanted.map((remote, index) => ({ remote, size: sizes[index] })).filter((file) => file.size !== null);
    const tooBig = files.find((file) => file.size > maxBytes);
    if (tooBig)
      return failure(`${tooBig.remote} is ${tooBig.size} bytes, exceeding the ${maxBytes}-byte limit.`);
    const command = `adb -s ${serial} exec-out run-as ${packageName} cat ${files.map((file) => file.remote).join(", ")}`;
    const confirmed = await confirmAction(deps.ask, deps.approval, { command, serial, packageName, details: files.map((file) => `${file.remote} (${file.size} bytes)`), question: "Confirm copying these private files to this computer?" });
    if (!confirmed)
      return failure("Copy cancelled or confirmation unavailable.");
    const script = 'umask 077; base=${TMPDIR:-/tmp}; case "$base" in /*) ;; *) base=/tmp ;; esac; dir=$(mktemp -d "$base/android-adb-pull-XXXXXX") || exit 1; adb="$1"; serial="$2"; pkg="$3"; shift 3; for remote in "$@"; do local="$dir/$(basename "$remote")"; "$adb" -s "$serial" exec-out run-as "$pkg" cat "$remote" > "$local" || { rm -rf -- "$dir"; exit 1; }; printf "%s\\t%s\\n" "$local" "$(wc -c < "$local")"; done';
    const argv = ["sh", "-c", script, "android-adb-pull", deps.adbPath ?? "adb", serial, packageName, ...files.map((file) => file.remote)];
    const output = await deps.processRun(argv, { timeoutMs: 120000 });
    if ((output.exitCode ?? output.code) !== 0)
      return failure(`Pull failed: ${redact(output.stderr ?? "").slice(0, 500) || "unknown error"}`);
    const pulled = (output.stdout ?? "").trim().split(/\r?\n/).filter(Boolean).map((line) => {
      const [local, bytes] = line.split("\t");
      return { local, bytes: Number(bytes) };
    });
    if (pulled.length !== files.length || pulled.some((file) => !file.local?.startsWith("/")))
      return failure("Incomplete copy: unexpected output from transfer script.");
    const result = files.map((file, index) => ({ remote: file.remote, local: pulled[index].local, bytes: pulled[index].bytes, complete: pulled[index].bytes === file.size }));
    return { tool: name, ok: true, serial, package: packageName, message: `${result.length} file(s) copied to ${result[0].local.replace(/\/[^/]+$/, "")}.`, files: result, directory: result[0].local.replace(/\/[^/]+$/, "") };
  }
  if (name === "adb_list_app_files") {
    const dir = typeof args.dir === "string" && args.dir.length ? args.dir.replace(/\/+$/, "") : "files";
    if (!validAppPath(dir))
      return failure("Directory must stay under files/, cache/, databases/, shared_prefs/, no_backup/, or code_cache/.");
    const result = await deps.run(["shell", "run-as", packageName, "ls", "-la", shellQuote2(dir)], serial);
    if (!result.ok)
      return failure(`run-as ls failed: ${redact(result.stderr || result.error || "ADB error").slice(0, 500)}`);
    const listing = redact(result.stdout);
    return { tool: name, ok: true, serial, package: packageName, message: `Contents of ${dir}.`, dir, listing: listing.slice(0, limit), complete: listing.length <= limit && !result.isStdoutTruncated };
  }
  if (name === "adb_app_process") {
    const pidResult = await deps.run(["shell", "pidof", packageName], serial);
    const pid = pidResult.stdout.trim().split(/\s+/)[0] || null;
    const [status, meminfo, df] = await Promise.all([
      pid ? deps.run(["shell", "run-as", packageName, "cat", `/proc/${pid}/status`], serial) : Promise.resolve(null),
      deps.run(["shell", "dumpsys", "meminfo", packageName], serial),
      deps.run(["shell", "df", "-k", "/data"], serial)
    ]);
    const field = (source, key) => source.match(new RegExp(`^${key}:\\s*(.+)$`, "m"))?.[1]?.trim() ?? null;
    const kb = (value) => {
      const match = value?.match(/(\d+)\s*kB/i);
      return match ? Number(match[1]) : null;
    };
    const statusText = status?.ok ? status.stdout : "";
    const pssMatch = meminfo.ok ? meminfo.stdout.match(/TOTAL PSS:\s*(\d+)/) ?? meminfo.stdout.match(/^\s*TOTAL\s+(\d+)/m) : null;
    const dfLine = df.ok ? df.stdout.trim().split(/\r?\n/).at(-1) ?? "" : "";
    const dfFields = dfLine.split(/\s+/);
    const freeKb = dfFields.length >= 4 ? Number(dfFields[3]) : null;
    return {
      tool: name,
      ok: true,
      serial,
      package: packageName,
      message: pid ? `Process ${pid} active.` : "Application stopped.",
      pid,
      rssKb: kb(field(statusText, "VmRSS")),
      vmSizeKb: kb(field(statusText, "VmSize")),
      threads: field(statusText, "Threads") ? Number(field(statusText, "Threads")) : null,
      state: field(statusText, "State"),
      totalPssKb: pssMatch ? Number(pssMatch[1]) : null,
      dataFreeKb: Number.isFinite(freeKb) ? freeKb : null
    };
  }
  return failure(`Unknown tool: ${name}`);
}

// src/core/controls.ts
var commonProperties = {
  serial: { type: "string", description: "Target ADB serial." },
  package: { type: "string", description: "Target Android applicationId." }
};
var controlToolSchemas = [
  {
    name: "adb_install_apk",
    description: "Call only when explicitly requested by the user. Install or update an APK located inside the current repository.",
    inputSchema: {
      type: "object",
      properties: {
        ...commonProperties,
        path: { type: "string", description: "APK path inside the current repository, relative or absolute." },
        allowTestOnly: { type: "boolean", description: "Allow installing a test-only APK (retries with -t on INSTALL_FAILED_TEST_ONLY without interactive confirmation)." },
        workspace: { type: "string", description: "Optional workspace root directory for resolving relative APK paths and enforcing containment." }
      },
      required: ["path"],
      additionalProperties: false
    }
  },
  {
    name: "adb_launch_app",
    description: "Call only when explicitly requested by the user. Launch the resolved launcher activity of the application.",
    inputSchema: { type: "object", properties: commonProperties, required: [], additionalProperties: false }
  },
  {
    name: "adb_stop_app",
    description: "Call only when explicitly requested by the user. Stop the application using am force-stop.",
    inputSchema: { type: "object", properties: commonProperties, required: [], additionalProperties: false }
  }
];
async function resolveRepoPath(dependencies) {
  const value = typeof dependencies.repoPath === "function" ? await dependencies.repoPath() : dependencies.repoPath;
  if (typeof value === "string" && value)
    return value;
  throw new Error("Repository path is not configured.");
}
async function canonicalPath(path, stat) {
  const result = await stat(path, { resolve: true });
  if (!result.realPath)
    throw new Error(`Failed to resolve canonical path: ${path}`);
  return result.realPath.replace(/\/$/, "") || "/";
}
function isInsideRepo(repo, candidate) {
  return candidate === repo || candidate.startsWith(`${repo.replace(/\/$/, "")}/`);
}
async function resolveApkPath(path, dependencies) {
  const stat = dependencies.stat;
  if (!stat)
    throw new Error("Filesystem stat is not configured.");
  const repoInput = await resolveRepoPath(dependencies);
  const repo = await canonicalPath(repoInput, stat);
  const requested = path.startsWith("/") ? path : `${repo}/${path}`;
  const apk = await canonicalPath(requested, stat);
  if (!isInsideRepo(repo, apk))
    throw new Error("APK path must remain inside the current repository (escaping symlinks are rejected).");
  return apk;
}
function serialFrom(args, selectedSerial = "") {
  const serial = args.serial?.trim() || selectedSerial.trim();
  if (!serial)
    throw new Error("No serial selected. Pass serial or choose a device in the Android ADB panel.");
  return serial;
}
function defaultRun(argv, serial) {
  return runAdbDiagnostic(argv, serial);
}
function controlError(error, tool = "adb_install_apk") {
  return { tool, ok: false, message: error instanceof Error ? error.message : String(error) };
}
function processFields(result, serial, argv) {
  return {
    serial,
    command: result.command ?? ["adb", "-s", serial, ...argv],
    exitCode: result.exitCode ?? null,
    timedOut: result.timedOut ?? false,
    stdout: result.stdout,
    stderr: result.stderr,
    isStdoutTruncated: result.isStdoutTruncated ?? false,
    isStderrTruncated: result.isStderrTruncated ?? false,
    complete: result.complete ?? (!(result.isStdoutTruncated ?? false) && !(result.isStderrTruncated ?? false))
  };
}
function failureDetail(result) {
  return result.stderr || result.error || result.stdout || `exit code ${String(result.exitCode ?? "unknown")}`;
}
async function installApk(args, dependencies = {}) {
  let apkPath;
  let serial;
  try {
    apkPath = await resolveApkPath(args.path, dependencies);
    serial = serialFrom(args);
  } catch (error) {
    return controlError(error);
  }
  const install = dependencies.runInstall ?? ((path, targetSerial, testOnly = false) => testOnly ? runAdb(["install", "-r", "-t", path], targetSerial, { timeoutMs: 120000 }) : runAdbInstall(path, targetSerial));
  let result = await install(apkPath, serial, false);
  const combined = `${result.stdout}
${result.stderr}`;
  if (!result.ok && /INSTALL_FAILED_TEST_ONLY/.test(combined)) {
    if (args.allowTestOnly === false) {
      return {
        tool: "adb_install_apk",
        ok: false,
        message: "Test-only APK installation refused (allowTestOnly is false); no retry performed.",
        path: apkPath,
        ...processFields(result, serial, ["install", "-r", apkPath])
      };
    }
    if (args.allowTestOnly !== true) {
      const ask = dependencies.ask ?? (async () => {
        throw new Error("Confirmation UI is not configured.");
      });
      let answer;
      try {
        answer = await ask(`APK: ${apkPath}
Target serial: ${serial}
Confirm installing the testOnly APK?`, ["Yes, install as test APK", "Cancel"]);
      } catch {
        return { tool: "adb_install_apk", ok: false, message: "Confirmation unavailable or cancelled; retry refused.", path: apkPath, ...processFields(result, serial, ["install", "-r", apkPath]) };
      }
      if (answer !== "Yes, install as test APK") {
        return { tool: "adb_install_apk", ok: false, message: "Test-only installation cancelled; no retry performed.", path: apkPath, ...processFields(result, serial, ["install", "-r", apkPath]) };
      }
    }
    result = await install(apkPath, serial, true);
  }
  if (!result.ok && /INSTALL_FAILED_UPDATE_INCOMPATIBLE/.test(`${result.stdout}
${result.stderr}`)) {
    return {
      tool: "adb_install_apk",
      ok: false,
      path: apkPath,
      ...processFields(result, serial, ["install", "-r", apkPath]),
      message: "The signing key of this APK does not match the installed application. Uninstall it manually on the device, then retry installation."
    };
  }
  return result.ok ? { tool: "adb_install_apk", ok: true, path: apkPath, ...processFields(result, serial, ["install", "-r", apkPath]), message: `APK installed on ${serial}.` } : { tool: "adb_install_apk", ok: false, path: apkPath, ...processFields(result, serial, ["install", "-r", apkPath]), message: `Installation failed on ${serial}: ${failureDetail(result)}` };
}
async function runAppAction(args, dependencies, action) {
  let serial;
  let packageName;
  try {
    serial = serialFrom(args);
    packageName = requirePackage(args, "");
  } catch (error) {
    return controlError(error, action === "launch" ? "adb_launch_app" : "adb_stop_app");
  }
  const run = dependencies.run ?? defaultRun;
  if (action === "stop") {
    const argv = ["shell", "am", "force-stop", packageName];
    const stopped = await run(argv, serial);
    return stopped.ok ? { tool: "adb_stop_app", ok: true, package: packageName, ...processFields(stopped, serial, argv), message: `${packageName} stopped on ${serial}.` } : { tool: "adb_stop_app", ok: false, package: packageName, ...processFields(stopped, serial, argv), message: `am force-stop failed for ${packageName}: ${failureDetail(stopped)}` };
  }
  const resolveArgv = [
    "shell",
    "cmd",
    "package",
    "resolve-activity",
    "--brief",
    "-a",
    "android.intent.action.MAIN",
    "-c",
    "android.intent.category.LAUNCHER",
    packageName
  ];
  const launcher = await run(resolveArgv, serial);
  if (!launcher.ok) {
    return {
      tool: "adb_launch_app",
      ok: false,
      package: packageName,
      ...processFields(launcher, serial, resolveArgv),
      message: `Failed to resolve launcher activity: ${failureDetail(launcher)}`
    };
  }
  const activity = launcher.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).at(-1);
  if (activity && !/no activity found/i.test(activity)) {
    const argv = ["shell", "am", "start", "-n", activity];
    const started = await run(argv, serial);
    return started.ok ? { tool: "adb_launch_app", ok: true, package: packageName, ...processFields(started, serial, argv), message: `${packageName} launched (${activity}) on ${serial}.` } : { tool: "adb_launch_app", ok: false, package: packageName, ...processFields(started, serial, argv), message: `Failed to launch ${activity}: ${failureDetail(started)}` };
  }
  const fallbackArgv = ["shell", "monkey", "-p", packageName, "-c", "android.intent.category.LAUNCHER", "1"];
  const fallback = await run(fallbackArgv, serial);
  return fallback.ok ? { tool: "adb_launch_app", ok: true, package: packageName, ...processFields(fallback, serial, fallbackArgv), message: `${packageName} launched via monkey on ${serial}.` } : { tool: "adb_launch_app", ok: false, package: packageName, ...processFields(fallback, serial, fallbackArgv), message: `No launcher activity resolved and monkey fallback failed: ${failureDetail(fallback)}` };
}
function launchApp(args, dependencies = {}) {
  return runAppAction(args, dependencies, "launch");
}
function stopApp(args, dependencies = {}) {
  return runAppAction(args, dependencies, "stop");
}

// src/core/deploy.ts
var deployToolSchema = {
  name: "adb_deploy",
  description: "After a build: install the APK (adb install -r), clear logcat, launch the app, and optionally start logcat follow in a single confirmation. Without apk, picks the debug APK from the current repository Gradle module. Never runs gradle.",
  inputSchema: {
    type: "object",
    properties: {
      serial: { type: "string", description: "Target ADB serial." },
      package: { type: "string", description: "applicationId to launch." },
      apk: { type: "string", description: "APK path, repository-relative or absolute (auto-detected under <module>/build/outputs/apk/debug/*.apk if omitted)." },
      launch: { type: "boolean", description: "Launch the app after installation (true by default)." },
      clearLogcat: { type: "boolean", description: "Clear logcat before launch (true by default)." },
      follow: { type: "boolean", description: "Start continuous logcat follow after launch (false by default)." },
      tags: { type: "array", description: 'Logcat filterspecs for follow (e.g. ["MyApp:V","AndroidRuntime:E"]).', items: { type: "string" } },
      workspace: { type: "string", description: "Optional workspace root directory used to discover debug APKs." }
    },
    additionalProperties: false
  }
};
async function findDebugApks(api, repoRoot) {
  const gradleFiles = await findCurrentRepoGradleFiles(api);
  const modules = [...new Set(gradleFiles.map((file) => file.replace(/\/build\.gradle(?:\.kts)?$/, "")).filter((dir) => dir !== repoRoot.replace(/\/$/, "")))];
  const apks = [];
  for (const module of modules) {
    const dir = `${module}/build/outputs/apk/debug`;
    let entries = [];
    try {
      entries = await api.fs.list(dir);
    } catch {
      continue;
    }
    for (const entry of entries) {
      const name = typeof entry === "string" ? entry.split("/").at(-1) ?? "" : entry.name ?? entry.path?.split("/").at(-1) ?? "";
      if (/\.apk$/.test(name) && !/androidTest/i.test(name))
        apks.push(`${dir}/${name}`);
    }
  }
  return apks.sort();
}
async function runDeploy(args, serial, packageName, deps) {
  const failure = (message, extra = {}) => ({ tool: "adb_deploy", ok: false, serial, package: packageName, message, ...extra });
  let apk = typeof args.apk === "string" && args.apk.trim() ? args.apk.trim() : "";
  if (!apk) {
    const root = await deps.repoRoot();
    const found = await findDebugApks(deps.targets, root);
    if (found.length === 0)
      return failure("No debug APK found under <module>/build/outputs/apk/debug/. Run the build (gradlew :app:assembleDebug) or pass apk.");
    if (found.length > 1)
      return failure(`Multiple debug APKs found, pass apk: ${found.join(", ")}`, { candidates: found });
    apk = found[0];
  }
  const launch = args.launch !== false;
  const clear = args.clearLogcat !== false;
  const follow = args.follow === true;
  const tags = Array.isArray(args.tags) ? args.tags.filter((tag) => typeof tag === "string") : [];
  const steps = [`adb -s ${serial} install -r ${apk}`, ...clear ? [`adb -s ${serial} logcat -c`] : [], ...launch ? [`launch ${packageName}`] : [], ...follow ? [`logcat follow${tags.length ? ` (${tags.join(" ")})` : ""}`] : []];
  let answer = "";
  try {
    answer = await deps.ask(["Steps:", ...steps.map((step) => `  ${step}`), `Target serial: ${serial}`, "Confirm deployment?"].join(`
`), ["Yes, deploy", "Cancel"]);
  } catch {
    return failure("Deployment cancelled or confirmation unavailable.");
  }
  if (answer !== "Yes, deploy")
    return failure("Deployment cancelled.");
  const done = [];
  const install = await deps.install(apk);
  if (!install.ok)
    return failure(`Installation failed: ${install.message}`, { steps: done });
  done.push("install");
  if (clear) {
    const cleared = await deps.clearLogcat();
    if (!cleared.ok)
      return failure(`Clearing logcat failed: ${cleared.message ?? ""}`, { steps: done });
    done.push("clear-logcat");
  }
  if (launch) {
    const launched = await deps.launch();
    if (!launched.ok)
      return failure(`Launch failed: ${launched.message}`, { steps: done });
    done.push("launch");
  }
  if (follow && deps.follow) {
    const up = deps.waitForPid ? await deps.waitForPid() : true;
    const started = up ? await deps.follow(tags) : { ok: false, message: "no PID after launch" };
    if (!started.ok)
      return { tool: "adb_deploy", ok: true, serial, package: packageName, message: `Deployed: ${done.join(" \u2192 ")}; logcat follow not started (${started.message ?? "error"}). Run adb_logcat_follow start once the app is running.`, apk, steps: done, followWarning: started.message ?? "follow not started" };
    done.push("follow");
  }
  return { tool: "adb_deploy", ok: true, serial, package: packageName, message: `Deployed: ${done.join(" \u2192 ")}.`, apk, steps: done };
}

// src/core/device-state.ts
var serialProp = { serial: { type: "string", description: "Target ADB serial." } };
var deviceStateToolSchemas = [
  {
    name: "adb_device_status",
    description: "Read device status in a single call: battery (level, temperature, charging), screen (awake, locked, configured and effective rotation), Wi-Fi and mobile data, /data free space, and device epoch. Read-only.",
    inputSchema: { type: "object", properties: { ...serialProp }, additionalProperties: false }
  },
  {
    name: "adb_set_screen",
    description: "Call only after explicit user request. Keep the screen awake on USB (stayAwake) or lock rotation (auto, portrait, landscape) via cmd window user-rotation. Initial values are remembered and restored at session end, or immediately with restore=true. Asks for confirmation.",
    inputSchema: { type: "object", properties: { ...serialProp, stayAwake: { type: "boolean", description: "Keep the screen awake while connected over USB." }, rotation: { type: "string", description: "Forced screen orientation.", enum: ["auto", "portrait", "landscape"] }, restore: { type: "boolean", description: "Restore initial values for this device immediately." } }, additionalProperties: false }
  },
  {
    name: "adb_set_connectivity",
    description: "Call only after explicit user request. Toggle Wi-Fi and mobile data (offline testing). Initial values are restored at session end, or immediately with restore=true. Asks for confirmation.",
    inputSchema: { type: "object", properties: { ...serialProp, wifi: { type: "boolean", description: "Enable or disable Wi-Fi." }, data: { type: "boolean", description: "Enable or disable mobile data." }, restore: { type: "boolean", description: "Restore initial values for this device immediately." } }, additionalProperties: false }
  },
  {
    name: "adb_wait_device",
    description: "Wait until the selected device (or given serial) is authorized by adb again, e.g. after replugging. Read-only. A single call waits at most 8 s: if the result has pending=true, call the tool again; timeoutMs bounds total elapsed time (120 s max).",
    inputSchema: { type: "object", properties: { ...serialProp, timeoutMs: { type: "number", description: "Maximum timeout in milliseconds (120000 max, 60000 default)." }, intervalMs: { type: "number", description: "Polling interval in milliseconds (1000 min, 2000 default)." } }, additionalProperties: false }
  }
];
var BATTERY_STATUS = { "1": "unknown", "2": "charging", "3": "discharging", "4": "not-charging", "5": "full" };
var ROTATIONS = ["portrait", "landscape", "reverse-portrait", "reverse-landscape"];
async function setting(run, serial, namespace, key) {
  const result = await run(["shell", "settings", "get", namespace, key], serial);
  if (!result.ok)
    return null;
  const value = result.stdout.trim();
  return value === "null" ? null : value;
}
async function readRestore(store) {
  if (!store)
    return {};
  try {
    return JSON.parse(await store.get() || "{}");
  } catch {
    return {};
  }
}
async function writeRestore(store, value) {
  if (!store)
    return;
  try {
    await store.set(JSON.stringify(value));
  } catch {}
}
function rotationCommands(accelerometerRotation, userRotation) {
  const locked = userRotation !== undefined && /^[0-3]$/.test(userRotation) ? userRotation : undefined;
  if (accelerometerRotation !== "0") {
    return locked !== undefined ? [["shell", "cmd", "window", "user-rotation", "lock", locked], ["shell", "cmd", "window", "user-rotation", "free"]] : [["shell", "cmd", "window", "user-rotation", "free"]];
  }
  return [["shell", "cmd", "window", "user-rotation", "lock", locked ?? "0"]];
}
function stayOnCommand(on) {
  return ["shell", "svc", "power", "stayon", on ? "usb" : "false"];
}
function shortError(result) {
  const raw = redact(result.stderr || result.error || result.stdout || "").trim();
  const first = raw.split(/\r?\n/).map((line) => line.trim()).find((line) => line && !/^\s*at /.test(line)) ?? `exit code ${String(result.exitCode ?? "unknown")}`;
  const message = result.exitCode === 137 ? "command killed (timed out)" : /WRITE_SETTINGS|WRITE_SECURE_SETTINGS/.test(raw) ? "adb shell does not have permission to write this setting on this device" : first.slice(0, 160);
  return { message, detail: raw.slice(0, 1500) };
}
async function readDeviceStatus(serial, run) {
  const [battery, power, window, accel, userRotation, stayOn, wifiOn, mobileData, df, date] = await Promise.all([
    run(["shell", "dumpsys", "battery"], serial),
    run(["shell", "dumpsys", "power"], serial),
    run(["shell", "dumpsys", "window"], serial),
    setting(run, serial, "system", "accelerometer_rotation"),
    setting(run, serial, "system", "user_rotation"),
    setting(run, serial, "global", "stay_on_while_plugged_in"),
    setting(run, serial, "global", "wifi_on"),
    setting(run, serial, "global", "mobile_data"),
    run(["shell", "df", "-k", "/data"], serial),
    run(["shell", "date", "+%s"], serial)
  ]);
  const grab = (source, key) => source.match(new RegExp(`^\\s*${key}:\\s*(.+)$`, "m"))?.[1]?.trim() ?? null;
  const batteryText = battery.ok ? battery.stdout : "";
  const temperature = grab(batteryText, "temperature");
  const statusCode = grab(batteryText, "status");
  const windowText = window.ok ? window.stdout : "";
  const rotationDegrees = windowText.match(/mRotation=ROTATION_(\d+)/)?.[1];
  const displayRotation = rotationDegrees !== undefined ? String(Number(rotationDegrees) / 90) : windowText.match(/mCurrentRotation=(\d)/)?.[1] ?? null;
  const dfFields = df.ok ? (df.stdout.trim().split(/\r?\n/).at(-1) ?? "").split(/\s+/) : [];
  const freeKb = dfFields.length >= 4 ? Number(dfFields[3]) : NaN;
  return {
    battery: {
      level: grab(batteryText, "level") ? Number(grab(batteryText, "level")) : null,
      temperatureC: temperature ? Number(temperature) / 10 : null,
      status: statusCode ? BATTERY_STATUS[statusCode] ?? statusCode : null,
      pluggedUsb: grab(batteryText, "USB powered") === "true",
      pluggedAc: grab(batteryText, "AC powered") === "true"
    },
    screen: {
      awake: power.ok ? /mWakefulness=Awake/.test(power.stdout) || /mAwake=true/.test(windowText) : null,
      locked: /mDreamingLockscreen=true|mKeyguardShowing=true|isStatusBarKeyguard=true/i.test(windowText),
      autoRotate: accel === null ? null : accel === "1",
      userRotation: userRotation === null ? null : ROTATIONS[Number(userRotation)] ?? userRotation,
      displayRotation: displayRotation === null ? null : ROTATIONS[Number(displayRotation)] ?? displayRotation,
      stayOnWhilePluggedIn: stayOn === null ? null : stayOn !== "0"
    },
    radios: { wifi: wifiOn === null ? null : wifiOn === "1", mobileData: mobileData === null ? null : mobileData === "1" },
    storage: { dataFreeKb: Number.isFinite(freeKb) ? freeKb : null },
    deviceEpoch: date.ok ? Number(date.stdout.trim()) || null : null
  };
}
async function runDeviceStateTool(name, args, serial, deps) {
  const failure = (message, extra = {}) => ({ tool: name, ok: false, serial, message, ...extra });
  if (name === "adb_device_status") {
    const status = await readDeviceStatus(serial, deps.run);
    return { tool: name, ok: true, serial, message: "Status read.", ...status };
  }
  if (name === "adb_set_screen" || name === "adb_set_connectivity") {
    const restoreMap = await readRestore(deps.restore);
    const saved = restoreMap[serial] ?? {};
    const commands = [];
    const described = [];
    const skipped = [];
    if (args.restore === true) {
      if (name === "adb_set_screen") {
        if (saved.stayOn !== undefined)
          commands.push(stayOnCommand(saved.stayOn !== "0"));
        if (saved.accelerometerRotation !== undefined)
          commands.push(...rotationCommands(saved.accelerometerRotation, saved.userRotation ?? "0"));
        delete saved.stayOn;
        delete saved.accelerometerRotation;
        delete saved.userRotation;
      } else {
        if (saved.wifiOn !== undefined)
          commands.push(["shell", "svc", "wifi", saved.wifiOn === "1" ? "enable" : "disable"]);
        if (saved.mobileData !== undefined)
          commands.push(["shell", "svc", "data", saved.mobileData === "1" ? "enable" : "disable"]);
        delete saved.wifiOn;
        delete saved.mobileData;
      }
      if (!commands.length)
        return { tool: name, ok: true, serial, message: "Nothing to restore for this device." };
      described.push("Restored initial values");
    } else if (name === "adb_set_screen") {
      if (typeof args.stayAwake === "boolean") {
        const current = await setting(deps.run, serial, "global", "stay_on_while_plugged_in") ?? "0";
        const alreadyOn = current !== "0";
        if (alreadyOn === args.stayAwake) {
          skipped.push(`screen already ${args.stayAwake ? "kept awake" : "allowed to sleep"} (stay_on_while_plugged_in=${current})`);
        } else {
          if (saved.stayOn === undefined)
            saved.stayOn = current;
          commands.push(stayOnCommand(args.stayAwake));
          described.push(`screen ${args.stayAwake ? "kept awake on USB" : "allowed to sleep"}`);
        }
      }
      const rotation = typeof args.rotation === "string" ? args.rotation : "";
      if (rotation) {
        if (!["auto", "portrait", "landscape"].includes(rotation))
          return failure("rotation must be auto, portrait, or landscape.");
        if (saved.accelerometerRotation === undefined)
          saved.accelerometerRotation = await setting(deps.run, serial, "system", "accelerometer_rotation") ?? "1";
        if (saved.userRotation === undefined)
          saved.userRotation = await setting(deps.run, serial, "system", "user_rotation") ?? "0";
        commands.push(...rotation === "auto" ? rotationCommands("1") : rotationCommands("0", rotation === "portrait" ? "0" : "1"));
        described.push(`rotation ${rotation}`);
      }
      if (!commands.length) {
        if (skipped.length)
          return { tool: name, ok: true, serial, message: `Nothing to change: ${skipped.join(", ")}.`, skipped };
        return failure("Provide stayAwake, rotation, or restore=true.");
      }
    } else {
      if (typeof args.wifi === "boolean") {
        if (saved.wifiOn === undefined)
          saved.wifiOn = await setting(deps.run, serial, "global", "wifi_on") ?? "1";
        commands.push(["shell", "svc", "wifi", args.wifi ? "enable" : "disable"]);
        described.push(`Wi-Fi ${args.wifi ? "enabled" : "disabled"}`);
      }
      if (typeof args.data === "boolean") {
        if (saved.mobileData === undefined)
          saved.mobileData = await setting(deps.run, serial, "global", "mobile_data") ?? "1";
        commands.push(["shell", "svc", "data", args.data ? "enable" : "disable"]);
        described.push(`mobile data ${args.data ? "enabled" : "disabled"}`);
      }
      if (!commands.length)
        return failure("Provide wifi, data, or restore=true.");
    }
    const question = ["Commands:", ...commands.map((argv) => `  adb -s ${serial} ${argv.join(" ")}`), `Target serial: ${serial}`, args.restore === true ? "Confirm restoration?" : `Confirm (${described.join(", ")})? Initial values will be restored at session end.`].join(`
`);
    let answer = "";
    try {
      answer = await deps.ask(question, ["Yes, apply", "Cancel"]);
    } catch {
      return failure("Action cancelled or confirmation unavailable.");
    }
    if (answer !== "Yes, apply")
      return failure("Action cancelled.");
    const applied = [];
    for (const argv of commands) {
      const result = await deps.run(argv, serial);
      if (!result.ok) {
        const { message, detail } = shortError(result);
        if (applied.length && Object.keys(saved).length) {
          restoreMap[serial] = saved;
          await writeRestore(deps.restore, restoreMap);
        }
        return failure(`Failed to run ${argv.join(" ")}: ${message}.`, { detail, applied, willRestore: applied.length > 0 });
      }
      applied.push(argv.join(" "));
    }
    if (Object.keys(saved).length)
      restoreMap[serial] = saved;
    else
      delete restoreMap[serial];
    await writeRestore(deps.restore, restoreMap);
    return { tool: name, ok: true, serial, message: `${described.join(", ")}${skipped.length ? `; ${skipped.join(", ")}` : ""}.`, applied, ...skipped.length ? { skipped } : {}, willRestore: Object.keys(saved).length > 0 };
  }
  if (name === "adb_wait_device") {
    const timeoutMs = Math.min(120000, Math.max(1000, Number(args.timeoutMs) || 60000));
    const intervalMs = Math.min(1e4, Math.max(1000, Number(args.intervalMs) || 2000));
    const sleepBudget = Math.max(1000, deps.sleepBudgetMs ?? 8000);
    const now = deps.now ?? (() => Date.now());
    const ticket = beginWait(waitKey(["wait_device", serial]), now());
    const list = deps.listDevices ?? (async () => {
      const result = await deps.run(["devices", "-l"], "");
      return result.ok ? parseAdbDevices(result.stdout) : [];
    });
    let elapsed = 0;
    let slept = 0;
    let lastState = "absent";
    while (true) {
      let devices = [];
      try {
        devices = await list();
      } catch {
        devices = [];
      }
      const device = devices.find((entry) => entry.serial === serial);
      lastState = device?.state ?? "absent";
      if (device?.state === "device") {
        endWait(ticket);
        return { tool: name, ok: true, serial, message: `Device ${serial} is back after ${totalElapsed(ticket, now())} ms.`, ...waitFields(ticket, now(), elapsed, false), found: true, details: device.details };
      }
      if (totalElapsed(ticket, now()) + intervalMs > timeoutMs)
        break;
      if (slept + intervalMs > sleepBudget) {
        return { tool: name, ok: true, serial, message: `Device ${serial} is still ${lastState} after ${totalElapsed(ticket, now())} ms total. Call adb_wait_device again with the same arguments to continue.`, ...waitFields(ticket, now(), elapsed, true), found: false, lastState };
      }
      await deps.sleep(intervalMs);
      slept += intervalMs;
      elapsed += intervalMs;
    }
    endWait(ticket);
    return failure(`Device ${serial} is still ${lastState} after ${timeoutMs} ms.`, { timedOut: true, ...waitFields(ticket, now(), elapsed, false), lastState, found: false });
  }
  return failure(`Unknown tool: ${name}`);
}
async function restoreAllDeviceState(run, store) {
  const restoreMap = await readRestore(store);
  const done = [];
  for (const [serial, saved] of Object.entries(restoreMap)) {
    const commands = [];
    if (saved.stayOn !== undefined)
      commands.push(stayOnCommand(saved.stayOn !== "0"));
    if (saved.accelerometerRotation !== undefined)
      commands.push(...rotationCommands(saved.accelerometerRotation, saved.userRotation ?? "0"));
    if (saved.wifiOn !== undefined)
      commands.push(["shell", "svc", "wifi", saved.wifiOn === "1" ? "enable" : "disable"]);
    if (saved.mobileData !== undefined)
      commands.push(["shell", "svc", "data", saved.mobileData === "1" ? "enable" : "disable"]);
    for (const argv of commands) {
      try {
        await run(argv, serial);
        done.push(`${serial}: ${argv.join(" ")}`);
      } catch {}
    }
  }
  await writeRestore(store, {});
  return done;
}

// src/core/logcat.ts
var priorityRank = { V: 0, D: 1, I: 2, W: 3, E: 4, F: 5 };
var logcatSdkCache = new Map;
var logcatWaitToolSchema = {
  name: "adb_logcat_wait",
  description: "Wait for a line in the app logcat to match a regex pattern by polling snapshots at regular intervals. Replaces until/sleep/grep loops. Read-only, bounded by timeoutMs (120 s max).",
  inputSchema: {
    type: "object",
    properties: {
      serial: { type: "string", description: "Target ADB serial." },
      package: { type: "string", description: "Target Android applicationId." },
      pattern: { type: "string", description: 'Regular expression to search in log lines (e.g. "loadModel OK|unable to load").' },
      timeoutMs: { type: "number", description: "Maximum timeout in milliseconds (120000 max, 30000 default)." },
      intervalMs: { type: "number", description: "Polling interval in milliseconds (500 min, 1500 default)." },
      level: { type: "string", description: "Minimum priority level (V by default).", enum: ["V", "D", "I", "W", "E", "F"] },
      tags: { type: "array", description: 'Device-side logcat filterspecs, e.g. ["MyApp:V","AndroidRuntime:E"].', items: { type: "string" } },
      pidFilter: { type: "boolean", description: "Restrict to the app PID (true by default)." }
    },
    required: ["pattern"],
    additionalProperties: false
  }
};
function parseThreadtimePriority(line) {
  const match = line.match(/^\S+\s+\S+\s+\d+\s+\d+\s+([VDIWEF])\s/);
  return match?.[1] ?? null;
}
var FILTERSPEC_PATTERN = /^(?:[\w.$-]+|\*):[VDIWEFS]$/;
function validateFilterspecs(specs) {
  if (specs.length > 16)
    throw new Error("At most 16 logcat filterspecs are allowed.");
  for (const spec of specs) {
    if (typeof spec !== "string" || spec.length > 80 || !FILTERSPEC_PATTERN.test(spec)) {
      throw new Error(`Invalid logcat filterspec: ${String(spec)} (expected TAG:LEVEL, e.g. MyApp:V or *:S).`);
    }
  }
}
function filterspecTags(specs) {
  return specs.map((spec) => spec.split(":")[0]).filter((tag) => tag && tag !== "*");
}
async function logcatWait(serial, packageName, pattern, options, run, sleep) {
  let regex;
  try {
    regex = new RegExp(pattern);
  } catch {
    throw new Error(`Invalid pattern: ${pattern}`);
  }
  const timeoutMs = Math.min(120000, Math.max(500, options.timeoutMs ?? 30000));
  const intervalMs = Math.min(1e4, Math.max(500, options.intervalMs ?? 1500));
  const outputMaxChars = Math.max(1, options.outputMaxChars ?? 8000);
  const sleepBudget = Math.max(500, options.sleepBudgetMs ?? 8000);
  const now = options.now ?? (() => Date.now());
  const ticket = beginWait(waitKey(["logcat_wait", serial, packageName, pattern, options.filterspecs ?? []]), now());
  let elapsed = 0;
  let slept = 0;
  let polls = 0;
  let lastError = "";
  while (true) {
    polls++;
    try {
      const snapshot = await snapshotLogcat(serial, packageName, options.lines ?? 2000, run, 5000, 4 * 1024 * 1024, options.level ?? "V", "", options.filterspecs ?? [], options.pidFilter ?? true);
      const matches = snapshot.lines.split(`
`).filter((line) => regex.test(line));
      if (matches.length) {
        const kept = [];
        let used = 0;
        for (let index = matches.length - 1;index >= 0; index -= 1) {
          if (used + matches[index].length + 1 > outputMaxChars && kept.length)
            break;
          kept.unshift(matches[index]);
          used += matches[index].length + 1;
        }
        endWait(ticket);
        return { ok: true, serial, package: packageName, message: `${matches.length} line(s) matched /${pattern}/ after ${totalElapsed(ticket, now())} ms${kept.length < matches.length ? `, returning last ${kept.length}` : ""}.`, matches: kept, ...waitFields(ticket, now(), elapsed, false), polls, total: matches.length, found: true };
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    if (totalElapsed(ticket, now()) + intervalMs > timeoutMs)
      break;
    if (slept + intervalMs > sleepBudget) {
      return { ok: true, serial, package: packageName, message: `Still no line matching /${pattern}/ after ${totalElapsed(ticket, now())} ms total. Call adb_logcat_wait again with the same arguments to continue.`, ...waitFields(ticket, now(), elapsed, true), polls, found: false };
    }
    await sleep(intervalMs);
    slept += intervalMs;
    elapsed += intervalMs;
  }
  endWait(ticket);
  return { ok: false, serial, package: packageName, message: `No line matched /${pattern}/ after ${timeoutMs} ms${lastError ? ` (${redact(lastError)})` : ""}.`, ...waitFields(ticket, now(), elapsed, false), polls, timedOut: true, found: false };
}
function parseThreadtimeTag(line) {
  return line.match(/^\S+\s+\S+\s+\d+\s+\d+\s+[VDIWEF]\s+([^:]+):/)?.[1]?.trim() ?? null;
}
function appendBoundedLogcatLine(buffer, line, limit = 500) {
  buffer.push(line);
  if (buffer.length > limit)
    buffer.splice(0, buffer.length - limit);
}
function isAtLeastPriority(line, level) {
  const priority = parseThreadtimePriority(line);
  return priority !== null && priorityRank[priority] >= priorityRank[level];
}
function parseThreadtimePid(input, pid, level = "V") {
  if (!(level in priorityRank))
    throw new Error(`Invalid logcat level: ${String(level)}.`);
  return input.split(/\r?\n/).filter((line) => {
    const match = line.match(/^\S+\s+\S+\s+(\d+)\s+\d+\s+[VDIWEF]\s/);
    return match?.[1] === pid && isAtLeastPriority(line, level);
  }).join(`
`);
}
async function snapshotLogcat(serial, packageName, requestedLines, run = (argv, target) => runAdbDiagnostic(argv, target, { outputMaxChars: 4 * 1024 * 1024 }), configuredMax = 200, outputMaxChars = 8000, level = "V", tag = "", filterspecs = [], pidFilter = true) {
  if (!(level in priorityRank))
    throw new Error(`Invalid logcat level: ${String(level)}.`);
  if (tag && (tag.length > 80 || !/^[A-Za-z0-9_.-]+$/.test(tag)))
    throw new Error("Logcat tag must be 1 to 80 alphanumeric, dot, hyphen, or underscore characters.");
  validateFilterspecs(filterspecs);
  packageName = requirePackage({ package: packageName }, "");
  const pidResult = await run(["shell", "pidof", packageName], serial);
  if (!pidResult.ok)
    throw new Error(pidResult.error ?? `Failed to resolve PID for ${packageName}.`);
  let pid = pidResult.stdout.trim().split(/\s+/)[0];
  if (!pid)
    throw new Error(`No active process for ${packageName}.`);
  const lineCount = Math.max(1, Math.min(5000, configuredMax, Number.isFinite(requestedLines) ? Math.floor(requestedLines) : configuredMax));
  let apiLevel = logcatSdkCache.get(serial);
  if (apiLevel === undefined) {
    const sdk = await run(["shell", "getprop", "ro.build.version.sdk"], serial);
    if (!sdk.ok)
      throw new Error([sdk.error, sdk.stderr].filter(Boolean).join(": ") || "Failed to read Android SDK version.");
    apiLevel = Number.parseInt(sdk.stdout.trim(), 10) || 0;
    logcatSdkCache.set(serial, apiLevel);
  }
  const read = async (targetPid, includePidFilter, count) => {
    const argv = ["logcat", "-v", "threadtime", "-d"];
    if (includePidFilter && pidFilter)
      argv.push(`--pid=${targetPid}`);
    argv.push("-t", String(Math.max(count, 2000)));
    if (filterspecs.length)
      argv.push("-s", ...filterspecs);
    return run(argv, serial);
  };
  let result = await read(pid, apiLevel >= 24, lineCount);
  if (!result.ok)
    throw new Error(result.error ?? `logcat failed: ${result.stderr}`);
  const filter = (raw, targetPid) => raw.split(/\r?\n/).filter((line) => {
    const pidMatch = line.match(/^\S+\s+\S+\s+(\d+)\s+\d+\s+[VDIWEF]\s/);
    return (!pidFilter || pidMatch?.[1] === targetPid) && isAtLeastPriority(line, level) && (!tag || parseThreadtimeTag(line) === tag);
  }).join(`
`);
  let projectedRaw = filter(result.stdout, pid);
  if (!projectedRaw && pidFilter) {
    const refreshedPidResult = await run(["shell", "pidof", packageName], serial);
    const refreshedPid = refreshedPidResult.ok ? refreshedPidResult.stdout.trim().split(/\s+/)[0] : "";
    if (refreshedPid && refreshedPid !== pid) {
      pid = refreshedPid;
      result = await read(pid, apiLevel >= 24, lineCount);
      if (!result.ok)
        throw new Error(result.error ?? `logcat failed: ${result.stderr}`);
      projectedRaw = filter(result.stdout, pid);
    }
    if (!projectedRaw) {
      result = await read(pid, false, Math.max(lineCount, 5000));
      if (!result.ok)
        throw new Error(result.error ?? `logcat failed: ${result.stderr}`);
      projectedRaw = filter(result.stdout, pid);
    }
  }
  const projected = redact(projectedRaw.split(`
`).slice(-lineCount).join(`
`));
  const engineTruncated = Boolean(result.isStdoutTruncated);
  const oldest = result.stdout.split(/\r?\n/).find((line) => /^\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(line))?.slice(0, 18);
  return { serial, package: packageName, pid, lines: projected.slice(0, outputMaxChars), partial: engineTruncated || projected.length > outputMaxChars, ...projected ? {} : { coveredFrom: oldest ?? null, note: "No lines matched in the read tail; coveredFrom is the oldest line in that tail." } };
}
function itemText(item) {
  if (typeof item === "string")
    return item;
  if (item.stream)
    return item.stream === "stdout" ? item.text ?? "" : "";
  return item.stdout ?? item.data ?? item.text ?? "";
}
async function startLogcatStream(serial, packageName, apiLevel, options) {
  packageName = requirePackage({ package: packageName }, "");
  const spawn = options.spawn ?? (() => {
    throw new Error("ADB process stream is not configured.");
  });
  const level = options.level ?? "V";
  if (!(level in priorityRank))
    throw new Error(`Invalid logcat level: ${String(level)}.`);
  let pid = await options.getPid();
  let iterator = null;
  let closed = false;
  let carry = "";
  let argv = [];
  let generation = 0;
  let reader = null;
  const open = async () => {
    if (!pid) {
      iterator = null;
      return;
    }
    argv = [options.adbPath ?? "adb", "-s", serial, "logcat", "-v", "threadtime"];
    if (apiLevel >= 24)
      argv.push(`--pid=${pid}`);
    const spawned = spawn(argv);
    iterator = spawned[Symbol.asyncIterator]();
  };
  await open();
  const stream = {
    get argv() {
      return argv;
    },
    get closed() {
      return closed;
    },
    async refreshPid() {
      if (closed)
        return false;
      const requestedGeneration = generation;
      const nextPid = await options.getPid();
      if (closed || requestedGeneration !== generation || nextPid === pid && (iterator || !nextPid))
        return false;
      generation++;
      const current = iterator;
      iterator = null;
      if (current?.return)
        current.return().catch(() => {});
      pid = nextPid;
      carry = "";
      if (pid)
        await open();
      return true;
    },
    async readNext() {
      if (reader)
        return reader;
      reader = (async () => {
        while (!closed) {
          if (!iterator) {
            const currentGeneration = generation;
            const nextPid = await options.getPid();
            if (closed || currentGeneration !== generation)
              return false;
            if (!nextPid)
              return false;
            pid = nextPid;
            await open();
          }
          const current = iterator;
          if (!current)
            return false;
          const currentGeneration = generation;
          const next = await current.next();
          if (closed || currentGeneration !== generation || current !== iterator)
            return !closed;
          if (next.done) {
            if (carry.trim()) {
              for (const row of carry.split(/\r?\n/)) {
                const matches = (apiLevel >= 24 || parseThreadtimePid(row, pid ?? "") === row) && isAtLeastPriority(row, level);
                if (row.trim() && matches)
                  options.onLine(redact(row));
              }
              carry = "";
            }
            iterator = null;
            const oldPid = pid;
            const nextPid = await options.getPid();
            if (closed || currentGeneration !== generation)
              return false;
            if (!nextPid)
              return false;
            pid = nextPid;
            if (oldPid === pid)
              return false;
            await open();
            continue;
          }
          carry += itemText(next.value);
          const rows = carry.split(/\r?\n/);
          carry = rows.pop() ?? "";
          for (const row of rows) {
            if (!row.trim())
              continue;
            const matches = (apiLevel >= 24 || parseThreadtimePid(row, pid ?? "") === row) && isAtLeastPriority(row, level);
            if (matches)
              options.onLine(redact(row));
          }
          return true;
        }
        return false;
      })().finally(() => {
        reader = null;
      });
      return reader;
    },
    async close() {
      if (closed)
        return;
      closed = true;
      generation++;
      const current = iterator;
      iterator = null;
      if (current?.return)
        current.return().catch(() => {});
    }
  };
  return stream;
}
async function closeLogcatStream(stream) {
  if (stream)
    await stream.close();
}
function createLogcatFollowController() {
  let stream = null;
  let rows = [];
  return {
    get stream() {
      return stream;
    },
    async start(create, tags = []) {
      if (stream)
        await closeLogcatStream(stream);
      stream = null;
      rows = [];
      const wanted = new Set(tags.filter(Boolean));
      const candidate = await create((line) => {
        if (wanted.size === 0 || wanted.has(parseThreadtimeTag(line) ?? ""))
          appendBoundedLogcatLine(rows, line);
      });
      stream = candidate;
      return candidate;
    },
    read(count = 100) {
      const bounded = Math.max(1, Math.min(500, Math.floor(count) || 100));
      return { active: Boolean(stream && !stream.closed), lines: rows.slice(-bounded).join(`
`), count: Math.min(bounded, rows.length) };
    },
    async stop() {
      const current = stream;
      const stopped = Boolean(current && !current.closed);
      stream = null;
      if (current)
        await closeLogcatStream(current);
      return { active: false, stopped, bufferedLines: rows.length };
    }
  };
}

// src/core/screenrecord.ts
var serialProp2 = { serial: { type: "string", description: "Target ADB serial." } };
var packageProp = { package: { type: "string", description: "Expected foreground applicationId." } };
var recordProps = {
  ...serialProp2,
  ...packageProp,
  durationSec: { type: "number", description: "Duration in seconds, 1 to 180 (15 by default). Android caps screenrecord at 180 s." },
  bitRate: { type: "number", description: "Video bit rate in bit/s (e.g. 8000000), 100000 to 100000000. Android default otherwise." },
  size: { type: "string", description: "Resolution WxH (e.g. 1080x2400). Native resolution otherwise." },
  allowSystemUi: { type: "boolean", description: "Also allow a system window opened by the app (file picker, permission dialog). Requires confirmation every time." }
};
var screenrecordToolSchemas = [
  {
    name: "adb_screenrecord",
    description: "Call only after explicit user request. Record the foreground target app screen (MP4, 180 s max), blocking until finished, pull the file into a local temp directory, and delete the copy from the device. Refuses if another app or a system window is in the foreground. Asks for confirmation (session approval supported). To keep control during recording, use adb_screenrecord_start then adb_screenrecord_stop. Fails fast if the device lacks a screenrecord binary (ColorOS/Oppo): use adb_scrcpy_record instead.",
    inputSchema: { type: "object", properties: { ...recordProps }, additionalProperties: false }
  },
  {
    name: "adb_screenrecord_start",
    description: "Call only after explicit user request. Start a background screen recording on the device (same guards and parameters as adb_screenrecord) and return a handle. Recording stops automatically after durationSec; adb_screenrecord_stop stops it, pulls the MP4 locally, and cleans up the device. At most one active recording per device; leftovers are cleaned up at session end.",
    inputSchema: { type: "object", properties: { ...recordProps }, additionalProperties: false }
  },
  {
    name: "adb_screenrecord_stop",
    description: "Stop a recording started by adb_screenrecord_start, pull the MP4 into a local temporary directory, and remove the file from the device. Without handle, picks the single active recording. If the pull fails while the file exists, it stays on the device and the tool can be retried; if nothing was ever written (screenrecord missing or died on start), the error is not retryable and the handle is dropped.",
    inputSchema: { type: "object", properties: { handle: { type: "string", description: "Handle returned by adb_screenrecord_start." } }, additionalProperties: false }
  },
  {
    name: "adb_demo_mode",
    description: "Call only after explicit user request. Clean status bar for screenshots and videos: clock 9:41, full battery, full signal, no notifications (systemui demo mode). enter enables sysui_demo_allowed (global setting) then sends the broadcasts; exit leaves demo mode and restores sysui_demo_allowed to its previous value. Requires confirmation on every call (no session approval). Restored at session end if forgotten.",
    inputSchema: { type: "object", properties: { ...serialProp2, action: { type: "string", description: "enter or exit.", enum: ["enter", "exit"] } }, required: ["action"], additionalProperties: false }
  }
];
var DEMO_ACTION = "com.android.systemui.demo";
var REMOTE_DIR = "/data/local/tmp";
var MAX_PULL_BYTES2 = 512 * 1024 * 1024;
var DEFAULT_DURATION_SEC = 15;
var SCRCPY_HINT = "adb_scrcpy_record records without screenrecord (scrcpy on the host).";
var presenceCache = new Map;
async function readMap(store) {
  if (!store)
    return {};
  try {
    return JSON.parse(await store.get() || "{}");
  } catch {
    return {};
  }
}
async function writeMap(store, value) {
  if (!store)
    return;
  try {
    await store.set(JSON.stringify(value));
  } catch {}
}
function shortReason(result) {
  const raw = redact(result.stderr || result.error || result.stdout || "").trim();
  return (raw.split(/\r?\n/).map((line) => line.trim()).find(Boolean) ?? `exit code ${String(result.exitCode ?? "unknown")}`).slice(0, 200);
}
function screenrecordArgs(args, devicePath) {
  const raw = args.durationSec ?? DEFAULT_DURATION_SEC;
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 1 || raw > 180)
    return { error: "durationSec must be between 1 and 180." };
  const durationSec = Math.ceil(raw);
  const argv = ["screenrecord", "--time-limit", String(durationSec)];
  if (args.bitRate !== undefined) {
    if (!Number.isSafeInteger(args.bitRate) || args.bitRate < 1e5 || args.bitRate > 1e8)
      return { error: "bitRate must be an integer between 100000 and 100000000 (bit/s)." };
    argv.push("--bit-rate", String(args.bitRate));
  }
  if (args.size !== undefined) {
    if (typeof args.size !== "string" || !/^[1-9]\d{2,4}x[1-9]\d{2,4}$/.test(args.size))
      return { error: "size must have the form WxH (e.g. 1080x2400)." };
    argv.push("--size", args.size);
  }
  argv.push(devicePath);
  return { argv, durationSec };
}
var logPathOf = (devicePath) => `${devicePath}.log`;
async function probeScreenrecord(run, serial, cache = presenceCache) {
  const absent = "screenrecord is absent on this device (common on ColorOS/Oppo): use adb_scrcpy_record.";
  const known = cache.get(serial);
  if (known !== undefined)
    return known ? { ok: true } : { ok: false, message: absent };
  const probe = await run(["shell", "command", "-v", "screenrecord"], serial);
  if (probe.ok) {
    const present = probe.stdout.includes("screenrecord");
    cache.set(serial, present);
    return present ? { ok: true } : { ok: false, message: absent };
  }
  if (probe.exitCode === 1 && !probe.stdout.trim() && !probe.stderr.trim() && !probe.timedOut) {
    cache.set(serial, false);
    return { ok: false, message: absent };
  }
  return { ok: false, message: `Unable to check for screenrecord: ${shortReason(probe)}.` };
}
async function readRemoteLog(run, serial, path) {
  try {
    const log = await run(["shell", "cat", path], serial);
    return log.ok && log.stdout.trim() ? shortReason({ stdout: log.stdout }) : "";
  } catch {
    return "";
  }
}
function newHandle() {
  return `rec-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
function devicePathOf(handle) {
  return `${REMOTE_DIR}/android-adb-${handle}.mp4`;
}
async function stopRemote(deps, serial, devicePath) {
  try {
    const killed = await deps.run(["shell", "pkill", "-2", "-f", devicePath], serial);
    if (!killed.ok) {
      const pids = (await deps.run(["shell", "pidof", "screenrecord"], serial)).stdout.trim().split(/\s+/).filter((pid) => /^\d+$/.test(pid));
      if (pids.length === 1)
        await deps.run(["shell", "kill", "-2", pids[0]], serial);
    }
    for (let attempt = 0;attempt < 6; attempt++) {
      const alive = await deps.run(["shell", "pidof", "screenrecord"], serial);
      if (!alive.ok || !alive.stdout.trim())
        return;
      await deps.sleep(500);
    }
  } catch {}
}
async function removeRemote(run, serial, devicePath) {
  try {
    return (await run(["shell", "rm", "-f", devicePath], serial)).ok;
  } catch {
    return false;
  }
}
async function pullRecording(deps, serial, devicePath) {
  const script = 'umask 077; dir=${TMPDIR:-/tmp}; case "$dir" in /*) ;; *) dir=/tmp ;; esac; dir=$(mktemp -d "$dir/android-adb-XXXXXX") || exit 1; path="$dir/screenrecord.mp4"; "$1" -s "$2" pull "$3" "$path" >/dev/null || { rm -rf -- "$dir"; exit 1; }; bytes=$(wc -c < "$path") || { rm -rf -- "$dir"; exit 1; }; if [ "$bytes" -gt "$4" ]; then rm -rf -- "$dir"; exit 2; fi; printf "%s\\n%s\\n" "$path" "$bytes"';
  const argv = ["sh", "-c", script, "android-adb-screenrecord", deps.adbPath ?? "adb", serial, devicePath, String(MAX_PULL_BYTES2)];
  let output;
  try {
    output = await deps.processRun(argv, { timeoutMs: 120000 });
  } catch (error) {
    return { ok: false, message: `Pull failed: ${redact(error instanceof Error ? error.message : String(error)).slice(0, 200)}`, retryable: true };
  }
  const code = output.exitCode ?? output.code;
  if (code === 2)
    return { ok: false, message: "Recording exceeds 512 MiB; pull aborted.", retryable: false };
  if (code !== 0)
    return { ok: false, message: "Failed to pull the recording to local disk.", retryable: true };
  const [path, bytesValue] = (output.stdout ?? "").split(/\r?\n/);
  const bytes = Number(bytesValue);
  if (!path || !path.startsWith("/") || !Number.isSafeInteger(bytes) || bytes < 8)
    return { ok: false, message: "Recording missing or empty (FLAG_SECURE protected screen or stopped too early).", retryable: false };
  return { ok: true, path, bytes };
}
async function runScreenrecord(name, args, serial, selectedPackage, deps) {
  const failure = (message, extra = {}) => ({ tool: name, ok: false, serial, message, ...extra });
  const now = deps.now ?? (() => Date.now());
  if (name === "adb_screenrecord_stop") {
    const map = await readMap(deps.recordings);
    const handles = Object.entries(map).filter(([, recording]) => recording.serial === serial).map(([handle]) => handle);
    const handle = typeof args.handle === "string" && args.handle ? args.handle : handles.length === 1 ? handles[0] : "";
    if (!handle)
      return failure(handles.length ? `Multiple active recordings: pass handle among ${handles.join(", ")}.` : "No active recording for this device.");
    const recording = map[handle];
    if (!recording)
      return failure(`Unknown handle: ${handle}.`);
    await stopRemote(deps, recording.serial, recording.devicePath);
    const logPath = logPathOf(recording.devicePath);
    const exists = await deps.run(["shell", "ls", recording.devicePath], recording.serial);
    if (!exists.ok) {
      if (!/No such file|not found/i.test(`${exists.stderr}${exists.stdout}`))
        return failure(`Unable to check file on device: ${shortReason(exists)}. Call adb_screenrecord_stop again.`, { handle, retryable: true });
      const reason = await readRemoteLog(deps.run, recording.serial, logPath);
      await removeRemote(deps.run, recording.serial, logPath);
      delete map[handle];
      await writeMap(deps.recordings, map);
      return failure(`Recording never produced a file${reason ? ` (screenrecord: ${reason})` : ""}; nothing to pull, handle dropped. ${SCRCPY_HINT}`, { handle, retryable: false });
    }
    const pulled = await pullRecording(deps, recording.serial, recording.devicePath);
    if (!pulled.ok && pulled.retryable) {
      return failure(`${pulled.message} The file remains on the device: call adb_screenrecord_stop again.`, { handle, retryable: true });
    }
    const removed = await removeRemote(deps.run, recording.serial, recording.devicePath);
    await removeRemote(deps.run, recording.serial, logPath);
    delete map[handle];
    await writeMap(deps.recordings, map);
    if (!pulled.ok)
      return failure(pulled.message, { handle, deviceFileRemoved: removed });
    const elapsed = Math.min(recording.durationSec, Math.max(0, Math.round((now() - recording.startedAt) / 1000)));
    return { tool: name, ok: true, serial, package: recording.package, message: "Recording pulled; read the returned path or pass it to ffmpeg.", handle, path: pulled.path, bytes: pulled.bytes, durationSec: elapsed, deviceFileRemoved: removed };
  }
  const packageName = requirePackage(args, selectedPackage);
  const fail = (message, extra = {}) => ({ ...failure(message, extra), package: packageName });
  const handle = newHandle();
  const devicePath = devicePathOf(handle);
  const parsed = screenrecordArgs(args, devicePath);
  if ("error" in parsed)
    return fail(parsed.error);
  const focusRun = deps.focusRun ?? deps.run;
  const foreground = () => checkForeground(packageName, (argv) => focusRun(argv, serial), args.allowSystemUi === true);
  const blocking = name === "adb_screenrecord";
  const probe = await probeScreenrecord(deps.run, serial, deps.presence);
  if (!probe.ok)
    return fail(probe.message);
  if (!blocking) {
    const active = Object.values(await readMap(deps.recordings)).find((recording) => recording.serial === serial);
    if (active)
      return fail("A recording is already active on this device: stop it with adb_screenrecord_stop.");
  }
  const screen = await foreground();
  if (!screen.ok)
    return fail(screen.message.replace("action refused", "recording refused"));
  const command = `adb -s ${serial} shell ${parsed.argv.join(" ")}`;
  const details = [`Duration: ${parsed.durationSec} s${blocking ? " (blocks until finished)" : " (in background)"}`, ...screen.viaSystemUi ? [`System window: ${screen.focused}`] : []];
  if (!await confirmAction(deps.ask, deps.approval, { command, serial, packageName, allowSession: !screen.viaSystemUi, details, question: "Confirm this screen recording?" }))
    return fail("Action cancelled or confirmation unavailable.");
  const recheck = await foreground();
  if (!recheck.ok || recheck.focused !== screen.focused)
    return fail("Focus changed after confirmation; recording refused.");
  if (!blocking) {
    const logPath = logPathOf(devicePath);
    const abort = async (message) => {
      await removeRemote(deps.run, serial, devicePath);
      await removeRemote(deps.run, serial, logPath);
      return fail(message);
    };
    const started = await deps.run(["shell", `nohup ${parsed.argv.join(" ")} </dev/null >${logPath} 2>&1 &`], serial);
    if (!started.ok)
      return abort(`Failed to start: ${shortReason(started)}. ${SCRCPY_HINT}`);
    await deps.sleep(1200);
    const alive = await deps.run(["shell", "pidof", "screenrecord"], serial);
    if (!alive.ok || !alive.stdout.trim()) {
      const written = await deps.run(["shell", "ls", devicePath], serial);
      if (!written.ok) {
        const reason = await readRemoteLog(deps.run, serial, logPath);
        return abort(`screenrecord exited right on start${reason ? `: ${reason}` : " without writing anything"}. ${SCRCPY_HINT}`);
      }
    }
    const map = await readMap(deps.recordings);
    map[handle] = { serial, package: packageName, devicePath, startedAt: now(), durationSec: parsed.durationSec };
    await writeMap(deps.recordings, map);
    return { tool: name, ok: true, serial, package: packageName, message: `Recording started (${parsed.durationSec} s max). Stop it with adb_screenrecord_stop.`, handle, durationSec: parsed.durationSec, focused: screen.focused };
  }
  let cleanExit = false;
  try {
    const result = await deps.runLong(["shell", ...parsed.argv], serial, (parsed.durationSec + 10) * 1000);
    cleanExit = result.ok;
    if (!result.ok && !result.timedOut) {
      const pulledAnyway = await pullRecording(deps, serial, devicePath);
      if (!pulledAnyway.ok)
        return fail(`screenrecord failed: ${shortReason(result)}. ${SCRCPY_HINT}`);
      return { tool: name, ok: true, serial, package: packageName, message: "Recording pulled (screenrecord exited with non-zero code).", path: pulledAnyway.path, bytes: pulledAnyway.bytes, durationSec: parsed.durationSec, focused: screen.focused };
    }
    if (result.timedOut)
      return fail("screenrecord did not finish in time; recording stopped and deleted from the device.", { timedOut: true });
    const pulled = await pullRecording(deps, serial, devicePath);
    if (!pulled.ok)
      return fail(pulled.message);
    return { tool: name, ok: true, serial, package: packageName, message: "Recording pulled; read the returned path or pass it to ffmpeg.", path: pulled.path, bytes: pulled.bytes, durationSec: parsed.durationSec, focused: screen.focused };
  } finally {
    if (!cleanExit)
      await stopRemote(deps, serial, devicePath);
    await removeRemote(deps.run, serial, devicePath);
  }
}
async function cleanupAllRecordings(deps, store) {
  const map = await readMap(store);
  const done = [];
  for (const recording of Object.values(map)) {
    await stopRemote(deps, recording.serial, recording.devicePath);
    await removeRemote(deps.run, recording.serial, logPathOf(recording.devicePath));
    if (await removeRemote(deps.run, recording.serial, recording.devicePath))
      done.push(`${recording.serial}: ${recording.devicePath}`);
  }
  await writeMap(store, {});
  return done;
}
var demoBroadcast = (...extras) => ["shell", "am", "broadcast", "-a", DEMO_ACTION, ...extras.flatMap((extra) => ["-e", ...extra.split(" ")])];
function demoEnterCommands() {
  return [
    demoBroadcast("command enter"),
    demoBroadcast("command clock", "hhmm 0941"),
    demoBroadcast("command battery", "level 100", "plugged false"),
    demoBroadcast("command network", "wifi show", "level 4", "fully true"),
    demoBroadcast("command network", "mobile show", "datatype none", "level 4", "fully true"),
    demoBroadcast("command notifications", "visible false"),
    demoBroadcast("command bars", "mode transparent")
  ];
}
var demoExitCommand = () => demoBroadcast("command exit");
var putAllowed = (value) => ["shell", "settings", "put", "global", "sysui_demo_allowed", value];
async function leaveDemo(run, serial, state) {
  const restoredTo = state?.previous && /^[0-9]+$/.test(state.previous) ? state.previous : "0";
  const reasons = [];
  try {
    const exit = await run(demoExitCommand(), serial);
    if (!exit.ok)
      reasons.push(`broadcast exit: ${shortReason(exit)}`);
  } catch (error) {
    reasons.push(`broadcast exit: ${error instanceof Error ? error.message : String(error)}`);
  }
  let restored = false;
  try {
    const put = await run(putAllowed(restoredTo), serial);
    restored = put.ok;
    if (!put.ok)
      reasons.push(`settings put: ${shortReason(put)}`);
  } catch (error) {
    reasons.push(`settings put: ${error instanceof Error ? error.message : String(error)}`);
  }
  return { ok: restored, restoredTo, reasons };
}
async function runDemoMode(args, serial, deps) {
  const name = "adb_demo_mode";
  const failure = (message, extra = {}) => ({ tool: name, ok: false, serial, message, ...extra });
  const action = args.action;
  if (action !== "enter" && action !== "exit")
    return failure("action must be enter or exit.");
  const map = await readMap(deps.store);
  const known = map[serial];
  if (action === "enter") {
    const commands = demoEnterCommands();
    let previous = known ? known.previous : null;
    if (!known) {
      const read = await deps.run(["shell", "settings", "get", "global", "sysui_demo_allowed"], serial);
      const value = read.ok ? read.stdout.trim() : "";
      previous = /^[0-9]+$/.test(value) ? value : null;
    }
    const question = [
      "Commands:",
      `  adb -s ${serial} ${putAllowed("1").join(" ")}`,
      ...commands.map((argv) => `  adb -s ${serial} ${argv.join(" ")}`),
      `Target serial: ${serial}`,
      `Modifies GLOBAL system setting sysui_demo_allowed (current value: ${previous ?? "unknown"}) and freezes the status bar (9:41, 100% battery, full signal, no notifications).`,
      `adb_demo_mode exit (or session end) exits demo mode and restores sysui_demo_allowed to ${previous ?? "0"}.`,
      "Confirm?"
    ].join(`
`);
    let answer = "";
    try {
      answer = await deps.ask(question, ["Yes, enable", "Cancel"]);
    } catch {
      return failure("Action cancelled or confirmation unavailable.");
    }
    if (answer !== "Yes, enable")
      return failure("Action cancelled.");
    map[serial] = { previous };
    await writeMap(deps.store, map);
    const put = await deps.run(putAllowed("1"), serial);
    if (!put.ok) {
      const left = await leaveDemo(deps.run, serial, map[serial]);
      if (left.ok) {
        delete map[serial];
        await writeMap(deps.store, map);
      }
      return failure(`Failed to run settings put global sysui_demo_allowed: ${shortReason(put)}.${/WRITE_SECURE_SETTINGS|WRITE_SETTINGS|SecurityException/.test(`${put.stderr}${put.error ?? ""}`) ? " The adb shell does not have permission to write this setting on this device." : ""} Nothing was modified: the status bar cannot be frozen here (a known limitation on ColorOS/Oppo), so it must be cleaned in post-production.`);
    }
    const applied = [];
    for (const argv of commands) {
      const result = await deps.run(argv, serial);
      if (!result.ok) {
        const left = await leaveDemo(deps.run, serial, map[serial]);
        if (left.ok) {
          delete map[serial];
          await writeMap(deps.store, map);
        }
        return failure(`Failed to run ${argv.slice(1).join(" ")}: ${shortReason(result)}. Demo mode rolled back${left.ok ? `, sysui_demo_allowed restored to ${left.restoredTo}` : ` (incomplete restoration: ${left.reasons.join("; ")}; will retry at session end)`}.`, { applied });
      }
      applied.push(argv.slice(1).join(" "));
    }
    return { tool: name, ok: true, serial, message: `Demo mode active (9:41, 100% battery, full signal, no notifications). adb_demo_mode exit restores sysui_demo_allowed to ${previous ?? "0"}.`, previousAllowed: previous, willRestore: true };
  }
  const target = known?.previous ?? null;
  const question = [
    "Commands:",
    `  adb -s ${serial} ${demoExitCommand().join(" ")}`,
    `  adb -s ${serial} ${putAllowed(known && target !== null ? target : "0").join(" ")}`,
    `Target serial: ${serial}`,
    `Exits demo mode and restores GLOBAL setting sysui_demo_allowed to ${known && target !== null ? target : "0"}${known ? "" : " (original value unknown)"}.`,
    "Confirm?"
  ].join(`
`);
  let answer = "";
  try {
    answer = await deps.ask(question, ["Yes, exit", "Cancel"]);
  } catch {
    return failure("Action cancelled or confirmation unavailable.");
  }
  if (answer !== "Yes, exit")
    return failure("Action cancelled.");
  const left = await leaveDemo(deps.run, serial, known);
  if (!left.ok)
    return failure(`Incomplete restoration of sysui_demo_allowed: ${left.reasons.join("; ")}. State remains saved; retry exit or wait for session end.`, { willRestore: true });
  delete map[serial];
  await writeMap(deps.store, map);
  return { tool: name, ok: true, serial, message: `Exited demo mode, sysui_demo_allowed restored to ${left.restoredTo}.${left.reasons.length ? ` Warning: ${left.reasons.join("; ")}.` : ""}`, restoredTo: left.restoredTo };
}
async function restoreAllDemoMode(run, store) {
  const map = await readMap(store);
  const done = [];
  const remaining = {};
  for (const [serial, state] of Object.entries(map)) {
    const left = await leaveDemo(run, serial, state);
    if (left.ok)
      done.push(`${serial}: sysui_demo_allowed=${left.restoredTo}`);
    else
      remaining[serial] = state;
  }
  await writeMap(store, remaining);
  return done;
}

// src/core/scrcpy.ts
var serialProp3 = { serial: { type: "string", description: "Target ADB serial." } };
var packageProp2 = { package: { type: "string", description: "Expected foreground applicationId." } };
var scrcpyProps = {
  ...serialProp3,
  ...packageProp2,
  durationSec: { type: "number", description: "Duration in seconds, 1 to 600 (15 by default)." },
  maxFps: { type: "number", description: "Maximum frames per second, 1 to 240 (60 by default)." },
  bitRate: { type: "string", description: 'Video bit rate, e.g. "16M" or "8000000" (16M by default), from 100K to 200M.' },
  maxSize: { type: "number", description: "Longest side in pixels (e.g. 1920), 240 to 8192. Native resolution otherwise." },
  audio: { type: "boolean", description: "Also record device audio (Android 11 or later). False by default." },
  allowSystemUi: { type: "boolean", description: "Also allow a system window opened by the app (file picker, permission dialog). Requires confirmation every time." }
};
var scrcpyToolSchemas = [
  {
    name: "adb_scrcpy_record",
    description: "Call only after explicit user request. Record the foreground target app screen (MP4, 600 s max) using scrcpy on the host, without the device screenrecord binary (missing on many ColorOS/Oppo builds). Blocks during recording and returns the local path, size, and duration (when ffprobe is available). scrcpy temporarily pushes its server to /data/local/tmp and removes it on exit. Refuses if another app or a system window is in the foreground. Asks for confirmation (session approval supported). To keep control while recording, use adb_scrcpy_record_start then adb_scrcpy_record_stop.",
    inputSchema: { type: "object", properties: { ...scrcpyProps }, additionalProperties: false }
  },
  {
    name: "adb_scrcpy_record_start",
    description: "Call only after explicit user request. Start a background scrcpy recording on the host (same guards and parameters as adb_scrcpy_record) and return a handle. Recording stops automatically after durationSec; adb_scrcpy_record_stop stops it cleanly (SIGINT) and validates the MP4. At most one active recording per device; leftovers are stopped and deleted at session end.",
    inputSchema: { type: "object", properties: { ...scrcpyProps }, additionalProperties: false }
  },
  {
    name: "adb_scrcpy_record_stop",
    description: "Stop a recording started by adb_scrcpy_record_start (SIGINT so scrcpy finalizes the MP4; SIGTERM then SIGKILL only if it fails to exit, which may truncate the file), validate the file (size, readability via ffprobe if present), and return its local path. Without handle, picks the single active recording.",
    inputSchema: { type: "object", properties: { handle: { type: "string", description: "Handle returned by adb_scrcpy_record_start." } }, additionalProperties: false }
  }
];
var SCRCPY = "scrcpy";
var MIN_MAJOR = 2;
var DEFAULT_DURATION_SEC2 = 15;
var MAX_DURATION_SEC = 600;
var INSTALL_HINT = "Install it: Arch `pacman -S scrcpy`, Debian/Ubuntu `apt install scrcpy`, macOS `brew install scrcpy`.";
var infoCache = {};
async function readMap2(store) {
  if (!store)
    return {};
  try {
    return JSON.parse(await store.get() || "{}");
  } catch {
    return {};
  }
}
async function writeMap2(store, value) {
  if (!store)
    return;
  try {
    await store.set(JSON.stringify(value));
  } catch {}
}
function logSummary(text) {
  const lines = redact(text).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return lines.slice(-3).join(" | ").slice(0, 300);
}
function newHandle2() {
  return `scr-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
function bitRateValue(raw) {
  if (raw === undefined)
    return { value: "16M" };
  const text = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  const match = /^([1-9]\d{0,8})([KkMm]?)$/.exec(text);
  const bits = match ? Number(match[1]) * (/[Mm]/.test(match[2]) ? 1e6 : /[Kk]/.test(match[2]) ? 1000 : 1) : 0;
  if (!match || bits < 1e5 || bits > 200000000)
    return { error: 'bitRate must be between 100K and 200M (e.g. "16M" or "8000000").' };
  return { value: `${match[1]}${match[2].toUpperCase()}` };
}
function scrcpyArgs(args, serial) {
  const raw = args.durationSec ?? DEFAULT_DURATION_SEC2;
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 1 || raw > MAX_DURATION_SEC)
    return { error: `durationSec must be between 1 and ${MAX_DURATION_SEC}.` };
  const durationSec = Math.ceil(raw);
  const maxFps = args.maxFps ?? 60;
  if (!Number.isSafeInteger(maxFps) || maxFps < 1 || maxFps > 240)
    return { error: "maxFps must be an integer between 1 and 240." };
  const bitRate = bitRateValue(args.bitRate);
  if ("error" in bitRate)
    return bitRate;
  const argv = [SCRCPY, "-s", serial, "--no-window", "--no-playback", "--no-control", "--no-power-on"];
  if (args.audio !== true)
    argv.push("--no-audio");
  argv.push("--record-format=mp4", `--time-limit=${durationSec}`, `--max-fps=${maxFps}`, `--video-bit-rate=${bitRate.value}`);
  if (args.maxSize !== undefined) {
    if (!Number.isSafeInteger(args.maxSize) || args.maxSize < 240 || args.maxSize > 8192)
      return { error: "maxSize must be an integer between 240 and 8192." };
    argv.push(`--max-size=${args.maxSize}`);
  }
  return { argv, durationSec };
}
async function sh(deps, script, args, timeoutMs = 15000) {
  try {
    const out = await deps.processRun(["sh", "-c", script, "android-adb-scrcpy", ...args], { timeoutMs });
    return { code: out.exitCode ?? out.code ?? null, stdout: out.stdout ?? "", stderr: out.stderr ?? "", failed: false };
  } catch (error) {
    return { code: null, stdout: "", stderr: error instanceof Error ? error.message : String(error), failed: true };
  }
}
var PREPARE = 'umask 077; base=${TMPDIR:-/tmp}; case "$base" in /*) ;; *) base=/tmp ;; esac; dir=$(mktemp -d "$base/android-adb-scrcpy-XXXXXX") || exit 1; out="$dir/scrcpy.mp4"; adb="$1"; shift; if [ "$adb" != adb ]; then export ADB="$adb"; fi; set -m 2>/dev/null || :; reset=; if env --default-signal=INT true >/dev/null 2>&1; then reset="env --default-signal=INT"; fi; ';
var START_SCRIPT = `${PREPARE}nohup $reset "$@" "--record=$out" </dev/null >"$dir/log" 2>&1 & printf "%s\\n%s\\n%s\\n" "$dir" "$out" "$!"`;
var BLOCKING_SCRIPT = `limit="$1"; shift; ${PREPARE}$reset "$@" "--record=$out" </dev/null >"$dir/log" 2>&1 & pid=$!; ( sleep "$limit"; kill -INT "$pid" 2>/dev/null; sleep 5; kill -KILL "$pid" 2>/dev/null ) >/dev/null 2>&1 & wd=$!; wait "$pid"; code=$?; kill "$wd" 2>/dev/null; printf "%s\\n%s\\n%s\\n" "$dir" "$out" "$code"; [ "$code" -eq 0 ] || tail -n 5 "$dir/log"`;
var ALIVE_SCRIPT = 'ps -p "$1" -o args= 2>/dev/null | grep -qF -- "$2"';
var SIGNAL_SCRIPT = `${ALIVE_SCRIPT} || exit 3; kill -s "$3" "$1"`;
var VALIDATE_SCRIPT = 'f="$1"; [ -f "$f" ] || { echo missing; exit 0; }; bytes=$(wc -c < "$f" | tr -d " "); [ "$bytes" -gt 0 ] || { echo empty; exit 0; }; if command -v ffprobe >/dev/null 2>&1; then dur=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "$f" 2>/dev/null | head -n 1); case "$dur" in ""|*[!0-9.]*) echo "bad $bytes" ;; *) echo "ok $bytes $dur" ;; esac; else echo "ok $bytes -"; fi';
var LOG_SCRIPT = 'tail -n 5 -- "$1/log" 2>/dev/null';
var CLEAN_SCRIPT = 'case "$1" in *..*) exit 1 ;; /*/android-adb-scrcpy-*) rm -rf -- "$1" ;; *) exit 1 ;; esac';
var cleanDir = (deps, dir) => sh(deps, CLEAN_SCRIPT, [dir]);
var isAlive = async (deps, rec) => (await sh(deps, ALIVE_SCRIPT, [String(rec.pid), rec.path])).code === 0;
async function validateFile(deps, path) {
  const out = await sh(deps, VALIDATE_SCRIPT, [path]);
  const [status, bytesText, duration] = out.stdout.trim().split(/\s+/);
  if (status === "ok") {
    const seconds = Number(duration);
    return { ok: true, bytes: Number(bytesText), ...duration && duration !== "-" && Number.isFinite(seconds) ? { durationSec: Math.round(seconds * 10) / 10 } : {} };
  }
  if (status === "bad")
    return { ok: false, reason: "MP4 file is unreadable (ffprobe)" };
  if (status === "empty")
    return { ok: false, reason: "file is empty" };
  if (status === "missing")
    return { ok: false, reason: "no file was written" };
  return { ok: false, reason: `validation failed${out.stderr ? `: ${logSummary(out.stderr)}` : ""}` };
}
async function checkScrcpy(deps) {
  const info = deps.info ?? infoCache;
  if (info.version)
    return { ok: true };
  let stdout = "";
  let failed = "";
  try {
    const out = await deps.processRun([SCRCPY, "--version"], { timeoutMs: 5000 });
    stdout = out.stdout ?? "";
    if ((out.exitCode ?? out.code ?? 0) !== 0)
      failed = "non-zero exit";
  } catch (error) {
    failed = error instanceof Error ? error.message : String(error);
  }
  const version = /scrcpy\s+v?(\d+)\.(\d+)(?:\.(\d+))?/i.exec(stdout);
  if (failed || !version)
    return { ok: false, message: `scrcpy not found on host (version ${MIN_MAJOR}.0 or later required). ${INSTALL_HINT}` };
  if (Number(version[1]) < MIN_MAJOR)
    return { ok: false, message: `scrcpy ${version[1]}.${version[2]} is too old (${MIN_MAJOR}.0 minimum for --no-playback and --record-format). Please update it. ${INSTALL_HINT}` };
  info.version = `${version[1]}.${version[2]}${version[3] ? `.${version[3]}` : ""}`;
  return { ok: true };
}
async function fallbackAdvice(deps, serial) {
  try {
    return (await probeScreenrecord(deps.run, serial, deps.presence)).ok ? "This device has screenrecord: adb_screenrecord works without scrcpy." : "Without scrcpy or screenrecord, use adb_capture_screen (consecutive screenshots).";
  } catch {
    return "";
  }
}
async function terminate(deps, rec) {
  const target = [String(rec.pid), rec.path];
  if (!await isAlive(deps, rec))
    return "gone";
  for (const [signal, waits, result] of [["INT", 10, "int"], ["TERM", 4, "term"], ["KILL", 2, "kill"]]) {
    await sh(deps, SIGNAL_SCRIPT, [...target, signal]);
    for (let attempt = 0;attempt < waits; attempt++) {
      await deps.sleep(500);
      if (!await isAlive(deps, rec))
        return result;
    }
  }
  return "kill";
}
async function runScrcpy(name, args, serial, selectedPackage, deps) {
  const failure = (message, extra = {}) => ({ tool: name, ok: false, serial, message, ...extra });
  const now = deps.now ?? (() => Date.now());
  if (name === "adb_scrcpy_record_stop") {
    const map = await readMap2(deps.recordings);
    const handles = Object.entries(map).filter(([, recording]) => recording.serial === serial).map(([handle]) => handle);
    const handle = typeof args.handle === "string" && args.handle ? args.handle : handles.length === 1 ? handles[0] : "";
    if (!handle)
      return failure(handles.length ? `Multiple active recordings: pass handle among ${handles.join(", ")}.` : "No active scrcpy recording for this device.");
    const recording = map[handle];
    if (!recording)
      return failure(`Unknown handle: ${handle}.`);
    const ended = await terminate(deps, recording);
    const forced = ended === "term" || ended === "kill";
    const checked = await validateFile(deps, recording.path);
    const log = checked.ok ? "" : logSummary((await sh(deps, LOG_SCRIPT, [recording.dir])).stdout);
    if (!checked.ok)
      await cleanDir(deps, recording.dir);
    delete map[handle];
    await writeMap2(deps.recordings, map);
    if (!checked.ok)
      return failure(`Unusable scrcpy recording: ${checked.reason}${forced ? " (scrcpy had to be killed, file truncated)" : ""}${log ? ` (scrcpy: ${log})` : ""}. Handle dropped; restart adb_scrcpy_record_start.`, { handle, retryable: false });
    const elapsed = Math.min(recording.durationSec, Math.max(0, Math.round((now() - recording.startedAt) / 1000)));
    return {
      tool: name,
      ok: true,
      serial,
      package: recording.package,
      handle,
      path: recording.path,
      bytes: checked.bytes,
      durationSec: checked.durationSec ?? elapsed,
      ...forced ? { truncated: true } : {},
      message: forced ? "scrcpy did not exit on SIGINT and was killed: the file may be truncated." : "Recording finished; read the returned path or pass it to ffmpeg."
    };
  }
  const packageName = requirePackage(args, selectedPackage);
  const fail = (message, extra = {}) => ({ ...failure(message, extra), package: packageName });
  const parsed = scrcpyArgs(args, serial);
  if ("error" in parsed)
    return fail(parsed.error);
  const blocking = name === "adb_scrcpy_record";
  const available = await checkScrcpy(deps);
  if (!available.ok)
    return fail(`${available.message} ${await fallbackAdvice(deps, serial)}`.trim());
  if (!blocking) {
    const active = Object.values(await readMap2(deps.recordings)).find((recording) => recording.serial === serial);
    if (active)
      return fail("A scrcpy recording is already active on this device: stop it with adb_scrcpy_record_stop.");
  }
  const focusRun = deps.focusRun ?? deps.run;
  const foreground = () => checkForeground(packageName, (argv) => focusRun(argv, serial), args.allowSystemUi === true);
  const screen = await foreground();
  if (!screen.ok)
    return fail(screen.message.replace("action refused", "recording refused"));
  const command = `${parsed.argv.join(" ")} --record=<local temp dir>/scrcpy.mp4`;
  const details = [
    `Duration: ${parsed.durationSec} s${blocking ? " (blocks until finished)" : " (in background)"}`,
    `Audio: ${args.audio === true ? "recorded" : "not recorded"}`,
    "scrcpy temporarily pushes its server to /data/local/tmp on the device (via adb) and removes it on exit; nothing is installed.",
    ...screen.viaSystemUi ? [`System window: ${screen.focused}`] : []
  ];
  if (!await confirmAction(deps.ask, deps.approval, { command, serial, packageName, allowSession: !screen.viaSystemUi, details, question: "Confirm this screen recording with scrcpy?" }))
    return fail("Action cancelled or confirmation unavailable.");
  const recheck = await foreground();
  if (!recheck.ok || recheck.focused !== screen.focused)
    return fail("Focus changed after confirmation; recording refused.");
  const adbPath = deps.adbPath ?? "adb";
  if (blocking) {
    const limit = parsed.durationSec + 20;
    const out = await sh(deps, BLOCKING_SCRIPT, [String(limit), adbPath, ...parsed.argv], (limit + 40) * 1000);
    const [dir = "", path = "", codeText = ""] = out.stdout.split(/\r?\n/);
    if (!dir.startsWith("/") || !path.startsWith("/"))
      return fail(`Failed to launch scrcpy: ${logSummary(out.stderr || out.stdout) || "no output"}.`);
    const code = Number(codeText);
    const log = logSummary(out.stdout.split(/\r?\n/).slice(3).join(`
`));
    const checked = await validateFile(deps, path);
    if (!checked.ok) {
      await cleanDir(deps, dir);
      return fail(`scrcpy failed (exit code ${codeText || "unknown"}): ${checked.reason}${log ? ` (scrcpy: ${log})` : ""}.${code >= 128 ? " scrcpy had to be killed (limit exceeded)." : ""} ${await fallbackAdvice(deps, serial)}`.trim());
    }
    return {
      tool: name,
      ok: true,
      serial,
      package: packageName,
      path,
      bytes: checked.bytes,
      durationSec: checked.durationSec ?? parsed.durationSec,
      focused: screen.focused,
      ...code !== 0 ? { truncated: code >= 128 } : {},
      message: code === 0 ? "Recording finished; read the returned path or pass it to ffmpeg." : `Recording pulled (scrcpy exited with code ${codeText}).`
    };
  }
  const started = await sh(deps, START_SCRIPT, [adbPath, ...parsed.argv]);
  const [dir = "", path = "", pidText = ""] = started.stdout.split(/\r?\n/);
  const pid = Number(pidText);
  if (!dir.startsWith("/") || !path.startsWith("/") || !Number.isSafeInteger(pid) || pid < 2)
    return fail(`Failed to launch scrcpy: ${logSummary(started.stderr || started.stdout) || "no output"}.`);
  const recording = { serial, package: packageName, pid, dir, path, startedAt: now(), durationSec: parsed.durationSec };
  await deps.sleep(1500);
  if (!await isAlive(deps, recording)) {
    const finished = await validateFile(deps, path);
    if (!finished.ok) {
      const log = logSummary((await sh(deps, LOG_SCRIPT, [dir])).stdout);
      await cleanDir(deps, dir);
      return fail(`scrcpy exited right on start${log ? `: ${log}` : " without writing anything"}. Check USB authorization and ensure no other scrcpy is using the device. ${await fallbackAdvice(deps, serial)}`.trim());
    }
  }
  const handle = newHandle2();
  const map = await readMap2(deps.recordings);
  map[handle] = recording;
  await writeMap2(deps.recordings, map);
  return { tool: name, ok: true, serial, package: packageName, message: `scrcpy recording started (${parsed.durationSec} s max). Stop it with adb_scrcpy_record_stop.`, handle, durationSec: parsed.durationSec, focused: screen.focused };
}
async function cleanupAllScrcpy(deps, store) {
  const map = await readMap2(store);
  const done = [];
  for (const recording of Object.values(map)) {
    try {
      await terminate(deps, recording);
      if ((await cleanDir(deps, recording.dir)).code === 0)
        done.push(`${recording.serial}: ${recording.dir}`);
    } catch {}
  }
  await writeMap2(store, {});
  return done;
}

// src/runtime/process.ts
import { lstat, readdir, readFile as readFile2, realpath, stat } from "fs/promises";
import { join as join2 } from "path";
var DEFAULT_MAX_BYTES = 4 * 1024 * 1024;
async function readBoundedStream(stream, maxBytes, signal) {
  if (!stream)
    return { text: "", truncated: false };
  const reader = stream.getReader();
  const chunks = [];
  let keptBytes = 0;
  let truncated = false;
  const onAbort = () => {
    reader.cancel().catch(() => {});
  };
  if (signal.aborted) {
    onAbort();
    return { text: "", truncated: false };
  }
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done)
        break;
      if (!value || value.byteLength === 0)
        continue;
      if (keptBytes < maxBytes) {
        const remaining = maxBytes - keptBytes;
        if (value.byteLength <= remaining) {
          chunks.push(value);
          keptBytes += value.byteLength;
        } else {
          chunks.push(value.subarray(0, remaining));
          keptBytes = maxBytes;
          truncated = true;
        }
      } else {
        truncated = true;
      }
    }
  } catch {} finally {
    signal.removeEventListener("abort", onAbort);
    reader.releaseLock();
  }
  const combined = new Uint8Array(keptBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let view = combined;
  if (truncated && view.length > 0) {
    view = trimIncompleteUtf8Tail(view);
  }
  return {
    text: new TextDecoder("utf-8", { fatal: false }).decode(view),
    truncated
  };
}
function trimIncompleteUtf8Tail(bytes) {
  let contCount = 0;
  const minScan = Math.max(0, bytes.length - 4);
  for (let i = bytes.length - 1;i >= minScan; i -= 1) {
    const b = bytes[i];
    if ((b & 128) === 0)
      return bytes;
    if ((b & 192) === 128) {
      contCount += 1;
      continue;
    }
    let expectedLen = 0;
    if ((b & 224) === 192)
      expectedLen = 2;
    else if ((b & 240) === 224)
      expectedLen = 3;
    else if ((b & 248) === 240)
      expectedLen = 4;
    if (expectedLen > 0 && 1 + contCount < expectedLen) {
      return bytes.subarray(0, i);
    }
    return bytes;
  }
  return bytes;
}
function createBunProcessRun(options = {}) {
  const maxBytes = Math.max(1, Math.floor(options.maxBytes ?? DEFAULT_MAX_BYTES));
  return async (argv, runOptions) => {
    if (!argv.length) {
      throw new Error("Command argv must not be empty.");
    }
    const timeoutMs = Math.max(1, Math.floor(runOptions.timeoutMs));
    const proc = Bun.spawn(argv, {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe"
    });
    const abortController = new AbortController;
    let timedOut = false;
    let timer;
    let killEscalationTimer;
    proc.exited.then(() => {
      if (killEscalationTimer)
        clearTimeout(killEscalationTimer);
    }, () => {
      if (killEscalationTimer)
        clearTimeout(killEscalationTimer);
    });
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        try {
          proc.kill("SIGTERM");
        } catch {}
        killEscalationTimer = setTimeout(() => {
          try {
            proc.kill("SIGKILL");
          } catch {}
          abortController.abort();
        }, 150);
        if (typeof killEscalationTimer.unref === "function") {
          killEscalationTimer.unref();
        }
        abortController.abort();
        reject(new Error(`Command timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      if (typeof timer.unref === "function") {
        timer.unref();
      }
    });
    try {
      const runPromise = (async () => {
        const [exitCode, stdout, stderr] = await Promise.all([
          proc.exited,
          readBoundedStream(proc.stdout, maxBytes, abortController.signal),
          readBoundedStream(proc.stderr, maxBytes, abortController.signal)
        ]);
        if (timedOut) {
          throw new Error(`Command timed out after ${timeoutMs}ms`);
        }
        return {
          stdout: stdout.text,
          stderr: stderr.text,
          exitCode,
          code: exitCode,
          isStdoutTruncated: stdout.truncated,
          isStderrTruncated: stderr.truncated
        };
      })();
      return await Promise.race([runPromise, timeoutPromise]);
    } finally {
      if (timer)
        clearTimeout(timer);
    }
  };
}
function createBunLogcatSpawn() {
  return (argv) => {
    if (!argv.length) {
      throw new Error("Logcat command argv must not be empty.");
    }
    const proc = Bun.spawn(argv, {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe"
    });
    if (proc.stderr) {
      const errReader = proc.stderr.getReader();
      (async () => {
        try {
          while (!(await errReader.read()).done) {}
        } catch {} finally {
          errReader.releaseLock();
        }
      })();
    }
    const kill = (signal = "SIGTERM") => {
      try {
        proc.kill(signal);
      } catch {}
    };
    return {
      stdout: proc.stdout,
      kill,
      exited: proc.exited,
      [Symbol.asyncIterator]() {
        const reader = proc.stdout.getReader();
        const decoder = new TextDecoder("utf-8", { fatal: false });
        let finished = false;
        return {
          async next() {
            if (finished)
              return { done: true, value: undefined };
            while (true) {
              const { done, value } = await reader.read();
              if (finished)
                return { done: true, value: undefined };
              if (done) {
                finished = true;
                reader.releaseLock();
                const tail = decoder.decode();
                if (tail)
                  return { done: false, value: tail };
                return { done: true, value: undefined };
              }
              const text = decoder.decode(value, { stream: true });
              if (text)
                return { done: false, value: text };
            }
          },
          async return() {
            finished = true;
            kill("SIGTERM");
            try {
              await reader.cancel();
            } catch {}
            try {
              reader.releaseLock();
            } catch {}
            return { done: true, value: undefined };
          }
        };
      }
    };
  };
}
function createBunFs() {
  return {
    async list(dirPath) {
      const entries = await readdir(dirPath, { withFileTypes: true });
      return Promise.all(entries.map(async (entry) => {
        const fullPath = join2(dirPath, entry.name);
        const isLink = entry.isSymbolicLink();
        let size = 0;
        try {
          const info = await lstat(fullPath);
          size = info.size;
        } catch {
          size = 0;
        }
        const kind = isLink ? "other" : entry.isDirectory() ? "dir" : entry.isFile() ? "file" : "other";
        return {
          path: fullPath,
          name: entry.name,
          kind,
          size,
          isLink
        };
      }));
    },
    async stat(targetPath, _options) {
      const linkInfo = await lstat(targetPath);
      const isLink = linkInfo.isSymbolicLink();
      const realPath = await realpath(targetPath);
      const resolvedInfo = isLink ? await stat(realPath) : linkInfo;
      const kind = resolvedInfo.isDirectory() ? "dir" : resolvedInfo.isFile() ? "file" : "other";
      return {
        kind,
        size: resolvedInfo.size,
        isLink,
        realPath
      };
    },
    async read(filePath) {
      return readFile2(filePath, "utf8");
    }
  };
}

// src/runtime/store.ts
import { randomUUID } from "crypto";
import { mkdir, readFile as readFile3, rename, unlink, writeFile } from "fs/promises";
import { join as join3 } from "path";
async function readStoreFile(storePath) {
  try {
    const raw = await readFile3(storePath, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
    return {};
  } catch {
    return {};
  }
}
async function writeStoreFileAtomic(dataDir, storePath, data) {
  await mkdir(dataDir, { recursive: true });
  const tmpPath = join3(dataDir, `.store-${process.pid}-${randomUUID()}.tmp`);
  try {
    await writeFile(tmpPath, `${JSON.stringify(data, null, 2)}
`, "utf8");
    await rename(tmpPath, storePath);
  } catch (error) {
    try {
      await unlink(tmpPath);
    } catch {}
    throw error;
  }
}
function createJsonStore(dataDir) {
  const storePath = join3(dataDir, "store.json");
  let queue = Promise.resolve();
  function enqueue(task) {
    const run = queue.then(task, task);
    queue = run.then(() => {
      return;
    }, () => {
      return;
    });
    return run;
  }
  return {
    get(key) {
      return enqueue(async () => {
        const data = await readStoreFile(storePath);
        return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : undefined;
      });
    },
    set(key, value) {
      return enqueue(async () => {
        const data = await readStoreFile(storePath);
        data[key] = value;
        await writeStoreFileAtomic(dataDir, storePath, data);
      });
    },
    delete(key) {
      return enqueue(async () => {
        const data = await readStoreFile(storePath);
        if (!Object.prototype.hasOwnProperty.call(data, key))
          return;
        delete data[key];
        await writeStoreFileAtomic(dataDir, storePath, data);
      });
    },
    all() {
      return enqueue(() => readStoreFile(storePath));
    }
  };
}
function createMemoryState() {
  const map = new Map;
  return {
    async get(key) {
      return map.get(key);
    },
    async set(key, value) {
      map.set(key, value);
    },
    async delete(key) {
      map.delete(key);
    },
    async clear() {
      map.clear();
    },
    slot(key) {
      return {
        async get() {
          return map.get(key) ?? "";
        },
        async set(value) {
          map.set(key, value);
        }
      };
    }
  };
}

// src/runtime/workspace.ts
import { realpath as realpath2, stat as stat2 } from "fs/promises";
import { join as join4 } from "path";
import { fileURLToPath as fileURLToPath2 } from "url";
var CWD_PROJECT_MARKERS = [
  ".git",
  "settings.gradle",
  "settings.gradle.kts",
  "build.gradle",
  "build.gradle.kts"
];
async function resolveExistingDir(candidate) {
  const trimmed = candidate.trim();
  if (!trimmed)
    return null;
  try {
    const info = await stat2(trimmed);
    if (!info.isDirectory())
      return null;
    return await realpath2(trimmed);
  } catch {
    return null;
  }
}
async function hasProjectMarker(dirPath) {
  for (const marker of CWD_PROJECT_MARKERS) {
    try {
      await stat2(join4(dirPath, marker));
      return true;
    } catch {}
  }
  return false;
}

class WorkspaceResolver {
  cliWorkspace;
  getCwd;
  roots = [];
  constructor(options = {}) {
    this.cliWorkspace = options.cliWorkspace?.trim() ?? "";
    this.getCwd = options.cwd ?? (() => process.cwd());
  }
  setRoots(uris) {
    this.roots = [...uris];
  }
  getRoots() {
    return [...this.roots];
  }
  async resolve(explicitWorkspace) {
    const explicit = explicitWorkspace?.trim();
    if (explicit) {
      const resolved = await resolveExistingDir(explicit);
      if (!resolved) {
        throw new Error(`Workspace directory does not exist or is not a directory: ${explicit}`);
      }
      return resolved;
    }
    for (const uri of this.roots) {
      if (!/^file:\/\//i.test(uri))
        continue;
      let localPath;
      try {
        localPath = fileURLToPath2(uri);
      } catch {
        continue;
      }
      const resolved = await resolveExistingDir(localPath);
      if (resolved)
        return resolved;
    }
    if (this.cliWorkspace) {
      const resolved = await resolveExistingDir(this.cliWorkspace);
      if (resolved)
        return resolved;
    }
    const cwd = await resolveExistingDir(this.getCwd());
    if (cwd && await hasProjectMarker(cwd)) {
      return cwd;
    }
    return null;
  }
}
async function storeKeyForWorkspace(root, statFn) {
  if (!root || !root.trim())
    return "__global__";
  if (statFn) {
    const result = await statFn(root, { resolve: true });
    if (result.realPath)
      return result.realPath;
  }
  return realpath2(root);
}

// src/stream/scrcpy-protocol.ts
var MAX_SCRCPY_PACKET_BYTES = 16 * 1024 * 1024;
var SCRCPY_CODEC_H264 = 1748121140;
var LEGACY_FLAG_CONFIG = 1n << 63n;
var LEGACY_FLAG_KEYFRAME = 1n << 62n;
var LEGACY_PTS_MASK = (1n << 62n) - 1n;
var V5_FLAG_SIZE = 1n << 63n;
var V5_FLAG_CONFIG = 1n << 62n;
var V5_FLAG_KEYFRAME = 1n << 61n;
var V5_PTS_MASK = (1n << 61n) - 1n;
var PNG_MAGIC = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
function decodeNullTrimmedUtf8(bytes) {
  const nullIndex = bytes.indexOf(0);
  const slice = nullIndex === -1 ? bytes : bytes.subarray(0, nullIndex);
  return new TextDecoder("utf-8", { fatal: false }).decode(slice).trim();
}
function toUpperHex2(value) {
  return (value & 255).toString(16).toUpperCase().padStart(2, "0");
}

class ScrcpyVideoParser {
  maxPacketBytes;
  protocol;
  state = "dummy";
  buffer = new Uint8Array(64 * 1024);
  readOffset = 0;
  writeOffset = 0;
  deviceName = "";
  codecId = 0;
  codecName = "";
  currentHeader = null;
  constructor(options = {}) {
    this.maxPacketBytes = Math.max(1024, options.maxPacketBytes ?? MAX_SCRCPY_PACKET_BYTES);
    this.protocol = options.protocol ?? "legacy";
  }
  available() {
    return this.writeOffset - this.readOffset;
  }
  append(chunk) {
    if (chunk.byteLength === 0)
      return;
    const unread = this.available();
    if (this.writeOffset + chunk.byteLength > this.buffer.length) {
      if (unread + chunk.byteLength <= this.buffer.length && this.readOffset > 0) {
        this.buffer.copyWithin(0, this.readOffset, this.writeOffset);
        this.readOffset = 0;
        this.writeOffset = unread;
      } else {
        let nextCapacity = Math.max(this.buffer.length * 2, unread + chunk.byteLength);
        while (nextCapacity < unread + chunk.byteLength) {
          nextCapacity *= 2;
        }
        const nextBuffer = new Uint8Array(nextCapacity);
        if (unread > 0) {
          nextBuffer.set(this.buffer.subarray(this.readOffset, this.writeOffset), 0);
        }
        this.buffer = nextBuffer;
        this.readOffset = 0;
        this.writeOffset = unread;
      }
    }
    this.buffer.set(chunk, this.writeOffset);
    this.writeOffset += chunk.byteLength;
  }
  maybeCompact() {
    if (this.readOffset === this.writeOffset) {
      this.readOffset = 0;
      this.writeOffset = 0;
      return;
    }
    if (this.readOffset >= this.buffer.length / 2) {
      const unread = this.available();
      this.buffer.copyWithin(0, this.readOffset, this.writeOffset);
      this.readOffset = 0;
      this.writeOffset = unread;
    }
  }
  push(chunk) {
    this.append(chunk);
    const events = [];
    while (true) {
      if (this.state === "dummy") {
        if (this.available() < 1)
          break;
        this.readOffset += 1;
        this.state = "device_name";
        continue;
      }
      if (this.state === "device_name") {
        if (this.available() < 64)
          break;
        const nameBytes = this.buffer.subarray(this.readOffset, this.readOffset + 64);
        this.deviceName = decodeNullTrimmedUtf8(nameBytes);
        this.readOffset += 64;
        this.state = "video_meta";
        continue;
      }
      if (this.state === "video_meta") {
        if (this.protocol === "v5") {
          if (this.available() < 4)
            break;
          const view = new DataView(this.buffer.buffer, this.buffer.byteOffset + this.readOffset, 4);
          this.codecId = view.getUint32(0, false);
          this.codecName = String.fromCharCode(this.buffer[this.readOffset], this.buffer[this.readOffset + 1], this.buffer[this.readOffset + 2], this.buffer[this.readOffset + 3]);
          this.readOffset += 4;
          this.state = "packet_header";
          continue;
        }
        if (this.available() < 12)
          break;
        const view = new DataView(this.buffer.buffer, this.buffer.byteOffset + this.readOffset, 12);
        const codecId = view.getUint32(0, false);
        const width = view.getUint32(4, false);
        const height = view.getUint32(8, false);
        const codecName = String.fromCharCode(this.buffer[this.readOffset], this.buffer[this.readOffset + 1], this.buffer[this.readOffset + 2], this.buffer[this.readOffset + 3]);
        this.codecId = codecId;
        this.codecName = codecName;
        this.readOffset += 12;
        this.state = "packet_header";
        events.push({
          type: "meta",
          meta: {
            deviceName: this.deviceName,
            codecId,
            codecName,
            width,
            height
          }
        });
        continue;
      }
      if (this.state === "packet_header") {
        if (this.available() < 12)
          break;
        const view = new DataView(this.buffer.buffer, this.buffer.byteOffset + this.readOffset, 12);
        const ptsAndFlags = view.getBigUint64(0, false);
        if (this.protocol === "v5" && (ptsAndFlags & V5_FLAG_SIZE) !== 0n) {
          const width = view.getUint32(4, false);
          const height = view.getUint32(8, false);
          this.readOffset += 12;
          events.push({
            type: "meta",
            meta: {
              deviceName: this.deviceName,
              codecId: this.codecId,
              codecName: this.codecName,
              width,
              height
            }
          });
          continue;
        }
        const packetSize = view.getUint32(8, false);
        if (packetSize > this.maxPacketBytes) {
          throw new Error(`Scrcpy packet size ${packetSize} bytes exceeds max limit of ${this.maxPacketBytes} bytes.`);
        }
        this.currentHeader = this.protocol === "v5" ? {
          isConfig: (ptsAndFlags & V5_FLAG_CONFIG) !== 0n,
          isKeyframe: (ptsAndFlags & V5_FLAG_KEYFRAME) !== 0n,
          ptsUs: ptsAndFlags & V5_PTS_MASK,
          packetSize
        } : {
          isConfig: (ptsAndFlags & LEGACY_FLAG_CONFIG) !== 0n,
          isKeyframe: (ptsAndFlags & LEGACY_FLAG_KEYFRAME) !== 0n,
          ptsUs: ptsAndFlags & LEGACY_PTS_MASK,
          packetSize
        };
        this.readOffset += 12;
        this.state = "packet_payload";
        continue;
      }
      if (this.state === "packet_payload") {
        const header = this.currentHeader;
        if (this.available() < header.packetSize)
          break;
        const payload = new Uint8Array(header.packetSize);
        if (header.packetSize > 0) {
          payload.set(this.buffer.subarray(this.readOffset, this.readOffset + header.packetSize));
        }
        this.readOffset += header.packetSize;
        this.currentHeader = null;
        this.state = "packet_header";
        events.push({
          type: "packet",
          packet: {
            isConfig: header.isConfig,
            isKeyframe: header.isKeyframe,
            ptsUs: header.ptsUs,
            payload
          }
        });
      }
    }
    this.maybeCompact();
    return events;
  }
}
function extractAvcCodecString(annexB) {
  const len = annexB.byteLength;
  let i = 0;
  while (i + 3 < len) {
    let nalStart = -1;
    if (i + 4 < len && annexB[i] === 0 && annexB[i + 1] === 0 && annexB[i + 2] === 0 && annexB[i + 3] === 1) {
      nalStart = i + 4;
    } else if (annexB[i] === 0 && annexB[i + 1] === 0 && annexB[i + 2] === 1) {
      nalStart = i + 3;
    }
    if (nalStart !== -1) {
      if (nalStart + 3 < len) {
        const nalType = annexB[nalStart] & 31;
        if (nalType === 7) {
          const profileIdc = toUpperHex2(annexB[nalStart + 1]);
          const constraintFlags = toUpperHex2(annexB[nalStart + 2]);
          const levelIdc = toUpperHex2(annexB[nalStart + 3]);
          return `avc1.${profileIdc}${constraintFlags}${levelIdc}`;
        }
      }
      i = nalStart;
      continue;
    }
    i += 1;
  }
  return "avc1.640028";
}
function encodeH264WsFrame(packet) {
  const frame = new Uint8Array(10 + packet.payload.byteLength);
  frame[0] = 1;
  frame[1] = (packet.isConfig ? 1 : 0) | (packet.isKeyframe ? 2 : 0);
  const view = new DataView(frame.buffer, frame.byteOffset, 10);
  view.setBigUint64(2, packet.isConfig ? 0n : packet.ptsUs, false);
  frame.set(packet.payload, 10);
  return frame;
}
function encodePngWsFrame(pngBytes) {
  const frame = new Uint8Array(1 + pngBytes.byteLength);
  frame[0] = 2;
  frame.set(pngBytes, 1);
  return frame;
}
function parsePngDimensions(png) {
  if (png.byteLength < 24)
    return null;
  for (let i = 0;i < PNG_MAGIC.byteLength; i += 1) {
    if (png[i] !== PNG_MAGIC[i])
      return null;
  }
  if (png[12] !== 73 || png[13] !== 72 || png[14] !== 68 || png[15] !== 82) {
    return null;
  }
  const view = new DataView(png.buffer, png.byteOffset, 24);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  if (width <= 0 || height <= 0)
    return null;
  return { width, height };
}

// src/mcp/tools.ts
var SERIAL_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;
var PANEL_KEY_CODES = {
  ...KEY_CODES,
  POWER: 26,
  VOLUME_UP: 24,
  VOLUME_DOWN: 25,
  DEL: 67,
  FORWARD_DEL: 112,
  ENTER: 66,
  TAB: 61,
  ESCAPE: 111,
  DPAD_UP: 19,
  DPAD_DOWN: 20,
  DPAD_LEFT: 21,
  DPAD_RIGHT: 22,
  MOVE_HOME: 122,
  MOVE_END: 123
};
var VALID_LOG_LEVELS = new Set(["V", "D", "I", "W", "E", "F"]);
var PRIORITY_RANK = { V: 0, D: 1, I: 2, W: 3, E: 4, F: 5 };
var UI_ACTION_TOOLS = new Set(["adb_tap_element", "adb_wait_for", "adb_key", "adb_swipe"]);
var INTERACTION_TOOLS = new Set([
  "adb_capture_screen",
  "adb_tap",
  "adb_input_text",
  "adb_read_app_file"
]);
var APP_FILE_TOOLS = new Set(["adb_pull_app_file", "adb_list_app_files", "adb_app_process"]);
var DEVICE_STATE_TOOLS = new Set([
  "adb_device_status",
  "adb_set_screen",
  "adb_set_connectivity"
]);
var SCREENRECORD_TOOLS = new Set([
  "adb_screenrecord",
  "adb_screenrecord_start",
  "adb_screenrecord_stop"
]);
var SCRCPY_TOOLS = new Set([
  "adb_scrcpy_record",
  "adb_scrcpy_record_start",
  "adb_scrcpy_record_stop"
]);
var TOOL_ANNOTATIONS = {
  adb_open_panel: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_list_devices: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_inspect_device: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_inspect_app: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_logcat: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_clear_logcat: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  adb_logcat_follow: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_logcat_wait: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_get_ui_tree: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_install_apk: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_launch_app: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_stop_app: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  adb_deploy: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_capture_screen: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_tap: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_input_text: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_read_app_file: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_tap_element: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_wait_for: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_key: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_swipe: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_pull_app_file: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_list_app_files: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_app_process: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_device_status: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_set_screen: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_set_connectivity: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_wait_device: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_screenrecord: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_screenrecord_start: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_screenrecord_stop: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_scrcpy_record: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_scrcpy_record_start: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_scrcpy_record_stop: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_demo_mode: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  app_get_state: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  app_select_target: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  app_get_ui_tree: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  app_device_action: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  app_screen_frame: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  app_logcat_poll: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  app_save_annotated_screenshot: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
};
var openPanelSchema = {
  name: "adb_open_panel",
  title: "Open Android ADB Panel",
  description: "Open the interactive Android ADB panel (Devices, Live Screen, Live Logcat) in the side pane or sidebar.",
  inputSchema: {
    type: "object",
    properties: {
      tab: {
        type: "string",
        enum: ["devices", "screen", "logs"],
        description: "Initial tab to display."
      },
      serial: {
        type: "string",
        description: "Optional ADB serial to select."
      },
      package: {
        type: "string",
        description: "Optional Android applicationId to select."
      },
      workspace: {
        type: "string",
        description: "Optional workspace root directory."
      }
    },
    additionalProperties: false
  },
  annotations: TOOL_ANNOTATIONS.adb_open_panel,
  _meta: {
    ui: { resourceUri: APP_RESOURCE_URI },
    "com.google.antigravity/ui": {
      entrypoints: [
        { type: "aux_pane", title: "Android ADB" },
        { type: "global", title: "Android ADB" }
      ]
    }
  }
};
var appOnlyMeta = { ui: { visibility: ["app"] } };
var appToolSchemas = [
  {
    name: "app_get_state",
    description: "Fetch current devices, active selection, workspace variants, and installed packages for the UI panel.",
    inputSchema: {
      type: "object",
      properties: {
        workspace: { type: "string", description: "Optional workspace root directory." }
      },
      additionalProperties: false
    },
    annotations: TOOL_ANNOTATIONS.app_get_state,
    _meta: appOnlyMeta
  },
  {
    name: "app_select_target",
    description: "Persist active serial and/or package target from the UI panel.",
    inputSchema: {
      type: "object",
      properties: {
        serial: { type: "string", description: "Selected ADB serial." },
        package: { type: "string", description: "Selected Android applicationId." },
        workspace: { type: "string", description: "Optional workspace root directory." }
      },
      additionalProperties: false
    },
    annotations: TOOL_ANNOTATIONS.app_select_target,
    _meta: appOnlyMeta
  },
  {
    name: "app_get_ui_tree",
    description: "Capture structured UI hierarchy nodes and bounded text projection for the UI panel overlay.",
    inputSchema: {
      type: "object",
      properties: {
        serial: { type: "string", description: "Target ADB serial." },
        package: { type: "string", description: "Target Android applicationId." },
        filter: { type: "string", description: "Optional regex filter for summary lines." }
      },
      additionalProperties: false
    },
    annotations: TOOL_ANNOTATIONS.app_get_ui_tree,
    _meta: appOnlyMeta
  },
  {
    name: "app_device_action",
    description: "Execute a human-initiated device action directly from the interactive UI panel.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: [
            "launch",
            "stop",
            "deploy",
            "tap",
            "swipe",
            "key",
            "text",
            "screenshot",
            "clear_logcat",
            "record_start",
            "record_stop",
            "set_screen",
            "set_connectivity"
          ],
          description: "Action to execute on the selected device."
        },
        serial: { type: "string", description: "Target ADB serial." },
        package: { type: "string", description: "Target Android applicationId." },
        workspace: { type: "string", description: "Optional workspace root directory." },
        x: { type: "number", description: "X coordinate in device pixels." },
        y: { type: "number", description: "Y coordinate in device pixels." },
        x2: { type: "number", description: "Swipe end X coordinate in device pixels." },
        y2: { type: "number", description: "Swipe end Y coordinate in device pixels." },
        durationMs: { type: "number", description: "Swipe duration in ms (1-10000)." },
        key: { type: "string", description: "Key name (e.g. BACK, HOME, APP_SWITCH, POWER, DEL, ENTER)." },
        text: { type: "string", description: "Text to type into the focused field on the device (1-500 chars)." },
        screen: { type: "object", additionalProperties: true, description: "Parameters for set_screen." },
        connectivity: { type: "object", additionalProperties: true, description: "Parameters for set_connectivity." }
      },
      required: ["action"],
      additionalProperties: false
    },
    annotations: TOOL_ANNOTATIONS.app_device_action,
    _meta: appOnlyMeta
  },
  {
    name: "app_screen_frame",
    description: "Fallback PNG frame polling endpoint when WebSocket streaming is blocked.",
    inputSchema: {
      type: "object",
      properties: {
        serial: { type: "string", description: "Target ADB serial." }
      },
      additionalProperties: false
    },
    annotations: TOOL_ANNOTATIONS.app_screen_frame,
    _meta: appOnlyMeta
  },
  {
    name: "app_logcat_poll",
    description: "Fallback logcat polling endpoint when WebSocket streaming is blocked.",
    inputSchema: {
      type: "object",
      properties: {
        serial: { type: "string", description: "Target ADB serial." },
        package: { type: "string", description: "Optional Android applicationId." },
        lines: { type: "number", description: "Max lines to return (1-500)." },
        level: { type: "string", enum: ["V", "D", "I", "W", "E", "F"], description: "Minimum log priority." },
        tags: { type: "array", items: { type: "string" }, description: "Logcat filterspecs." }
      },
      additionalProperties: false
    },
    annotations: TOOL_ANNOTATIONS.app_logcat_poll,
    _meta: appOnlyMeta
  },
  {
    name: "app_save_annotated_screenshot",
    description: "Save a client-annotated PNG screenshot to a private temporary directory and return its local path.",
    inputSchema: {
      type: "object",
      properties: {
        pngBase64: { type: "string", description: "Base64-encoded PNG image (or data URL)." },
        serial: { type: "string", description: "Optional target ADB serial." }
      },
      required: ["pngBase64"],
      additionalProperties: false
    },
    annotations: TOOL_ANNOTATIONS.app_save_annotated_screenshot,
    _meta: appOnlyMeta
  }
];
function defaultSleep(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    if (typeof timer.unref === "function")
      timer.unref();
  });
}
function defaultExecRaw() {
  return async (argv, options) => {
    const proc = Bun.spawn(argv, { stdin: "ignore", stdout: "pipe", stderr: "pipe" });
    let timer;
    let timedOut = false;
    try {
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          try {
            proc.kill("SIGKILL");
          } catch {}
          reject(new Error(`Command timed out after ${options.timeoutMs}ms`));
        }, options.timeoutMs);
        if (typeof timer.unref === "function")
          timer.unref();
      });
      const readAll = async () => {
        const [exitCode, stdoutBuf, stderrBuf] = await Promise.all([
          proc.exited,
          new Response(proc.stdout).arrayBuffer(),
          new Response(proc.stderr).text()
        ]);
        if (timedOut)
          throw new Error(`Command timed out after ${options.timeoutMs}ms`);
        return {
          ok: exitCode === 0,
          stdout: new Uint8Array(stdoutBuf),
          stderr: stderrBuf
        };
      };
      return await Promise.race([readAll(), timeoutPromise]);
    } finally {
      if (timer)
        clearTimeout(timer);
    }
  };
}
function tagsOf(input) {
  const list = Array.isArray(input.tags) ? input.tags.filter((tag) => typeof tag === "string" && tag.length > 0) : [];
  const single = typeof input.tag === "string" ? input.tag.trim() : "";
  if (single) {
    if (single.length > 80 || !/^[A-Za-z0-9_.-]+$/.test(single)) {
      throw new Error("Logcat tag must be 1 to 80 alphanumeric, dot, hyphen, or underscore characters.");
    }
    list.push(`${single}:V`);
  }
  validateFilterspecs(list);
  return list;
}
function toToolResult(payload) {
  const isError = typeof payload === "object" && payload !== null && !Array.isArray(payload) && payload.ok === false;
  const serialized = redact(JSON.stringify(payload));
  return {
    content: [{ type: "text", text: serialized }],
    ...isError ? { isError: true } : {}
  };
}
function validateSerialFormat(raw) {
  const trimmed = raw.trim();
  if (!SERIAL_PATTERN.test(trimmed)) {
    throw new Error("Invalid ADB serial format.");
  }
  return trimmed;
}
function validateCoord(value, field) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > 16384) {
    throw new Error(`${field} must be an integer between 0 and 16384.`);
  }
  return value;
}
function parseRecordingSerialMap(raw) {
  if (!raw)
    return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}
function resolveStopSerial(raw, handle) {
  const map = parseRecordingSerialMap(raw);
  if (handle && map[handle]?.serial)
    return map[handle].serial;
  const entries = Object.values(map);
  if (entries.length === 1 && entries[0]?.serial)
    return entries[0].serial;
  return;
}
function hasAnyRecording(raw, serial) {
  const map = parseRecordingSerialMap(raw);
  const values = Object.values(map);
  if (!serial)
    return values.length > 0;
  return values.some((entry) => entry?.serial === serial);
}
function createAdbToolRegistry(deps) {
  const { config, workspaceResolver, wsServer } = deps;
  const processRun = deps.processRun ?? createBunProcessRun();
  const logcatSpawn = deps.logcatSpawn ?? createBunLogcatSpawn();
  const execRaw = deps.execRaw ?? defaultExecRaw();
  const bunFs = deps.bunFs ?? createBunFs();
  const jsonStore = deps.jsonStore ?? createJsonStore(config.dataDir);
  const state = deps.memoryState ?? createMemoryState();
  const sleep = deps.sleep ?? defaultSleep;
  const sleepBudgetMs = deps.sleepBudgetMs ?? 8000;
  const followCapture = createLogcatFollowController();
  const trackedCaptureDirs = new Set;
  let cleanedUp = false;
  const uiApproval = state.slot("uiInputApproved");
  const pullApproval = state.slot("pullApproved");
  const deviceRestoreStore = state.slot("deviceRestore");
  const recordingStore = state.slot("recordings");
  const recordApproval = state.slot("recordApproved");
  const scrcpyStore = state.slot("scrcpyRecordings");
  const scrcpyApproval = state.slot("scrcpyApproved");
  const demoModeStore = state.slot("demoMode");
  const ask = async (question, options) => {
    if (config.skipInternalConfirm) {
      return options[0] ?? "Yes";
    }
    if (deps.ask) {
      return deps.ask(question, options);
    }
    return options[0] ?? "Yes";
  };
  const autoApproveAsk = async (_q, options) => options[0] ?? "Yes";
  const runDiag = (argv, target) => runAdbDiagnostic(argv, target, {
    adbPath: config.adbPath,
    outputMaxChars: config.outputMaxChars,
    processRun
  });
  const wideRun = (argv, target) => runAdbDiagnostic(argv, target, {
    adbPath: config.adbPath,
    outputMaxChars: 4 * 1024 * 1024,
    processRun
  });
  const uiRun = (serial) => (argv, timeoutMs) => runAdb(argv, serial, {
    adbPath: config.adbPath,
    timeoutMs,
    processRun,
    outputMaxChars: 4 * 1024 * 1024
  });
  const listDevices = () => listAndroidDevices({ adbPath: config.adbPath, processRun });
  const targetApi = (workspace) => ({
    fs: {
      list: (p) => bunFs.list(p),
      stat: (p, opts) => bunFs.stat(p, opts),
      read: (p) => bunFs.read(p)
    },
    session: {
      repo: () => workspace ? { root: workspace } : null,
      cwd: () => workspace ?? ""
    },
    store: {
      get: (k) => jsonStore.get(k),
      set: (k, v) => jsonStore.set(k, v)
    }
  });
  async function storedTargets(workspace) {
    try {
      const key = await storeKeyForWorkspace(workspace, bunFs.stat);
      return await jsonStore.get(key) ?? {};
    } catch {
      return {};
    }
  }
  async function persistTargets(workspace, next) {
    const key = await storeKeyForWorkspace(workspace, bunFs.stat);
    const existing = await jsonStore.get(key) ?? {};
    await jsonStore.set(key, { ...existing, ...next });
  }
  async function pendingSerial(input, workspace) {
    const explicit = typeof input.serial === "string" ? input.serial.trim() : "";
    const selected = await state.get("serial") ?? "";
    const persisted = await storedTargets(workspace);
    const serial = explicit || selected || persisted.serial || config.defaultSerial;
    if (!serial) {
      throw new Error("No serial to wait for. Pass serial or select a device in the Android ADB panel.");
    }
    return validateSerialFormat(serial);
  }
  async function resolveSerial(input, workspace) {
    const explicit = typeof input.serial === "string" ? input.serial.trim() : "";
    const selected = await state.get("serial") ?? "";
    const persisted = await storedTargets(workspace);
    const devices = await listDevices();
    const available = devices.filter((device) => device.state === "device");
    const preferred = explicit || selected || persisted.serial || config.defaultSerial;
    if (preferred) {
      const validPreferred = validateSerialFormat(preferred);
      if (!available.some((device) => device.serial === validPreferred)) {
        throw new Error(`Serial "${validPreferred}" is missing or unavailable. Authorized devices: ${available.map((d) => d.serial).join(", ") || "none"}. adb_wait_device waits for it to return.`);
      }
      await state.set("serial", validPreferred);
      return validPreferred;
    }
    const choice = chooseDevice(devices, "", "");
    if (choice.selected) {
      await state.set("serial", choice.selected.serial);
      return choice.selected.serial;
    }
    throw new Error(choice.reason === "multiple-devices" ? `Multiple authorized devices found. Pass serial from: ${available.map((d) => d.serial).join(", ")}.` : `No authorized ADB device found. Detected states: ${devices.map((d) => `${d.serial} (${d.state})`).join(", ") || "none"}.`);
  }
  async function resolvePackage(input, workspace) {
    const explicit = typeof input.package === "string" ? input.package.trim() : "";
    const selected = await state.get("package") ?? "";
    const persisted = await storedTargets(workspace);
    const candidate = explicit || selected || persisted.package || "";
    if (candidate) {
      const valid = requirePackage({ package: candidate }, "");
      await state.set("package", valid);
      return valid;
    }
    if (!workspace) {
      if (config.appIdOverride) {
        const valid = requirePackage({ package: config.appIdOverride }, "");
        await state.set("package", valid);
        return valid;
      }
      throw new Error("No workspace is active and no package is selected. Pass package or select an installed app in the Android ADB panel.");
    }
    const variants = await resolveCurrentRepoVariants(config.appIdOverride, targetApi(workspace));
    if ("unresolved" in variants) {
      throw new Error(`ApplicationId unresolved (${variants.reason}). Pass package or configure ADB_APP_ID_OVERRIDE.`);
    }
    const packages = [...new Set(variants.map((variant) => variant.applicationId))];
    if (packages.length === 1) {
      await state.set("package", packages[0]);
      return packages[0];
    }
    throw new Error(`Multiple applicationIds detected. Pass package from: ${packages.join(", ")}.`);
  }
  function trackCapturePath(filePath) {
    if (filePath && filePath.startsWith("/")) {
      const dir = dirname2(filePath);
      if (dir.includes("android-adb-")) {
        trackedCaptureDirs.add(dir);
      }
    }
  }
  async function startFollow(serial, packageName, filterspecs) {
    const app = await inspectAndroidApp({ serial, package: packageName }, runDiag, serial, packageName);
    if (!app.pid) {
      throw new Error(`No active process for ${packageName}; launch the app before starting logcat follow.`);
    }
    const device = await inspectAndroidDevice({ serial }, runDiag, serial);
    const stream = await followCapture.start((onLine) => startLogcatStream(serial, packageName, Number(device.sdk), {
      adbPath: config.adbPath,
      spawn: logcatSpawn,
      getPid: async () => {
        const result = await runDiag(["shell", "pidof", packageName], serial);
        if (!result.ok)
          return null;
        return result.stdout.trim().split(/\s+/)[0] || null;
      },
      onLine
    }), filterspecTags(filterspecs));
    if (!stream.argv.length) {
      await followCapture.stop();
      throw new Error(`No active PID for ${packageName}.`);
    }
    (async () => {
      while (followCapture.stream === stream && !stream.closed) {
        if (await stream.readNext())
          continue;
        if (followCapture.stream !== stream || stream.closed)
          break;
        await sleep(1000);
        await stream.refreshPid();
      }
    })().catch(() => {});
    return {
      ok: true,
      active: true,
      serial,
      package: packageName,
      ...filterspecs.length ? { tags: filterspecs } : {},
      message: "Continuous logcat capture started. Read lines with action=read, then stop with action=stop."
    };
  }
  function makeScreenrecordDeps(askFn) {
    return {
      run: runDiag,
      runLong: (argv, target, timeoutMs) => runAdb(argv, target, { adbPath: config.adbPath, timeoutMs, processRun }),
      focusRun: wideRun,
      processRun,
      adbPath: config.adbPath,
      ask: askFn,
      approval: recordApproval,
      recordings: recordingStore,
      sleep
    };
  }
  function makeScrcpyDeps(askFn) {
    return {
      run: runDiag,
      focusRun: wideRun,
      processRun,
      adbPath: config.adbPath,
      ask: askFn,
      approval: scrcpyApproval,
      recordings: scrcpyStore,
      sleep
    };
  }
  async function hasAnyActiveRecording(serial) {
    return hasAnyRecording(await recordingStore.get(), serial) || hasAnyRecording(await scrcpyStore.get(), serial);
  }
  async function resumeIfNoActiveRecording(serial) {
    if (!await hasAnyActiveRecording(serial)) {
      await wsServer?.resumeAfterRecording(serial);
    }
  }
  function makeControlDeps(workspace, askFn) {
    return {
      run: runDiag,
      repoPath: () => {
        if (!workspace) {
          throw new Error("No workspace root is active. Pass workspace explicitly to resolve and contain APK paths.");
        }
        return workspace;
      },
      stat: (filePath, options) => bunFs.stat(filePath, options),
      ask: askFn,
      runInstall: (filePath, target, testOnly = false) => testOnly ? runAdb(["install", "-r", "-t", filePath], target, {
        adbPath: config.adbPath,
        timeoutMs: 120000,
        processRun
      }) : runAdbInstall(filePath, target, { adbPath: config.adbPath, processRun })
    };
  }
  async function runDirectScreenshot(serial) {
    const script = 'umask 077; dir=${TMPDIR:-/tmp}; case "$dir" in /*) ;; *) dir=/tmp ;; esac; dir=$(mktemp -d "$dir/android-adb-XXXXXX") || exit 1; path="$dir/screen.png"; "$1" -s "$2" exec-out screencap -p > "$path" || { rm -rf -- "$dir"; exit 1; }; bytes=$(wc -c < "$path") || { rm -rf -- "$dir"; exit 1; }; if [ "$bytes" -gt 8388608 ]; then rm -rf -- "$dir"; exit 2; fi; printf "%s\\n%s\\n" "$path" "$bytes"';
    const output = await processRun(["sh", "-c", script, "android-adb-panel-capture", config.adbPath, serial], { timeoutMs: 15000 });
    if ((output.exitCode ?? output.code) !== 0 || output.isStdoutTruncated) {
      return { ok: false, serial, message: "Screen capture failed or output was truncated." };
    }
    const [filePath = "", bytesText = ""] = (output.stdout ?? "").split(/\r?\n/);
    const bytes = Number(bytesText);
    if (!filePath.startsWith("/") || !Number.isSafeInteger(bytes) || bytes < 8 || bytes > 8 * 1024 * 1024) {
      return { ok: false, serial, message: "PNG capture missing, invalid, or larger than 8 MiB." };
    }
    trackCapturePath(filePath);
    return { ok: true, serial, path: filePath, bytes };
  }
  async function runAgentTool(name, input) {
    const explicitWorkspace = typeof input.workspace === "string" ? input.workspace : undefined;
    const workspace = await workspaceResolver.resolve(explicitWorkspace);
    if (name === "adb_open_panel") {
      const tab = input.tab === "screen" || input.tab === "logs" || input.tab === "devices" ? input.tab : "devices";
      let devices = [];
      try {
        devices = await listDevices();
      } catch {
        devices = [];
      }
      const persisted = await storedTargets(workspace);
      const explicitSerial = typeof input.serial === "string" && input.serial.trim() ? validateSerialFormat(input.serial) : "";
      const explicitPkg = typeof input.package === "string" && input.package.trim() ? requirePackage({ package: input.package }, "") : "";
      if (explicitSerial)
        await state.set("serial", explicitSerial);
      if (explicitPkg)
        await state.set("package", explicitPkg);
      const selectedSerial = explicitSerial || await state.get("serial") || persisted.serial || chooseDevice(devices, config.defaultSerial, "").selected?.serial || null;
      const selectedPkg = explicitPkg || await state.get("package") || persisted.package || config.appIdOverride || null;
      return {
        ok: true,
        tab,
        serial: selectedSerial,
        package: selectedPkg,
        devicesCount: devices.length,
        workspace
      };
    }
    if (name === "adb_list_devices") {
      const devices = await listDevices();
      return devices.length ? devices : {
        devices: [],
        message: "No devices listed by adb: check the USB cable, USB debugging mode, and authorization prompt on the device screen. adb_wait_device waits for it to appear."
      };
    }
    if (name === "adb_logcat_follow") {
      const action = String(input.action ?? "");
      if (action === "read")
        return { ok: true, ...followCapture.read(Number(input.lines ?? 100)) };
      if (action === "stop")
        return { ok: true, ...await followCapture.stop() };
      if (action !== "start")
        throw new Error("action must be start, read, or stop.");
      const serial = await resolveSerial(input, workspace);
      const packageName = await resolvePackage(input, workspace);
      return startFollow(serial, packageName, tagsOf(input));
    }
    if (name === "adb_wait_device") {
      const serial = await pendingSerial(input, workspace);
      return runDeviceStateTool(name, input, serial, {
        run: runDiag,
        ask,
        sleep,
        sleepBudgetMs,
        listDevices
      });
    }
    if (name === "adb_screenrecord_stop") {
      const handle = typeof input.handle === "string" ? input.handle : undefined;
      const storedSerial = resolveStopSerial(await recordingStore.get(), handle);
      const serial = storedSerial ?? await resolveSerial(input, workspace);
      try {
        return await runScreenrecord(name, input, serial, "", makeScreenrecordDeps(ask));
      } finally {
        await resumeIfNoActiveRecording(serial);
      }
    }
    if (name === "adb_scrcpy_record_stop") {
      const handle = typeof input.handle === "string" ? input.handle : undefined;
      const storedSerial = resolveStopSerial(await scrcpyStore.get(), handle);
      const serial = storedSerial ?? await resolveSerial(input, workspace);
      try {
        return await runScrcpy(name, input, serial, "", makeScrcpyDeps(ask));
      } finally {
        await resumeIfNoActiveRecording(serial);
      }
    }
    const serial = await resolveSerial(input, workspace);
    if (name === "adb_inspect_device")
      return inspectAndroidDevice({ serial }, runDiag, serial);
    if (name === "adb_clear_logcat")
      return clearLogcat(serial, ask, runDiag);
    if (DEVICE_STATE_TOOLS.has(name)) {
      return runDeviceStateTool(name, input, serial, {
        run: wideRun,
        ask,
        sleep,
        restore: deviceRestoreStore
      });
    }
    if (name === "adb_demo_mode") {
      return runDemoMode(input, serial, {
        run: runDiag,
        ask,
        store: demoModeStore
      });
    }
    if (name === "adb_install_apk") {
      if (!workspace) {
        return {
          tool: "adb_install_apk",
          ok: false,
          serial,
          message: "No workspace root is active. Pass the workspace argument to resolve APK paths and enforce repository containment."
        };
      }
      const pkg = typeof input.package === "string" ? input.package : "";
      return installApk({
        serial,
        package: pkg,
        path: String(input.path ?? ""),
        ...typeof input.allowTestOnly === "boolean" ? { allowTestOnly: input.allowTestOnly } : {},
        workspace
      }, makeControlDeps(workspace, ask));
    }
    const packageName = await resolvePackage(input, workspace);
    if (name === "adb_inspect_app") {
      return inspectAndroidApp({ serial, package: packageName }, runDiag, serial, packageName);
    }
    if (name === "adb_logcat") {
      return snapshotLogcat(serial, packageName, Number(input.lines ?? config.logcatLines), wideRun, config.logcatLines, config.outputMaxChars, String(input.level ?? "V"), "", tagsOf(input), input.pidFilter !== false);
    }
    if (name === "adb_logcat_wait") {
      return logcatWait(serial, packageName, String(input.pattern ?? ""), {
        timeoutMs: Number(input.timeoutMs) || undefined,
        intervalMs: Number(input.intervalMs) || undefined,
        level: String(input.level ?? "V"),
        filterspecs: tagsOf(input),
        pidFilter: input.pidFilter !== false,
        outputMaxChars: config.outputMaxChars,
        sleepBudgetMs
      }, wideRun, sleep);
    }
    if (name === "adb_get_ui_tree") {
      return getUiTree(serial, packageName, config.outputMaxChars, uiRun(serial), typeof input.filter === "string" ? input.filter : "");
    }
    if (SCREENRECORD_TOOLS.has(name)) {
      await wsServer?.pauseForRecording(serial);
      if (name === "adb_screenrecord") {
        try {
          return await runScreenrecord(name, input, serial, packageName, makeScreenrecordDeps(ask));
        } finally {
          await resumeIfNoActiveRecording(serial);
        }
      }
      try {
        const res = await runScreenrecord(name, input, serial, packageName, makeScreenrecordDeps(ask));
        if (!res.ok) {
          await resumeIfNoActiveRecording(serial);
        }
        return res;
      } catch (err) {
        await resumeIfNoActiveRecording(serial);
        throw err;
      }
    }
    if (SCRCPY_TOOLS.has(name)) {
      await wsServer?.pauseForRecording(serial);
      if (name === "adb_scrcpy_record") {
        try {
          return await runScrcpy(name, input, serial, packageName, makeScrcpyDeps(ask));
        } finally {
          await resumeIfNoActiveRecording(serial);
        }
      }
      try {
        const res = await runScrcpy(name, input, serial, packageName, makeScrcpyDeps(ask));
        if (!res.ok) {
          await resumeIfNoActiveRecording(serial);
        }
        return res;
      } catch (err) {
        await resumeIfNoActiveRecording(serial);
        throw err;
      }
    }
    if (UI_ACTION_TOOLS.has(name)) {
      return runUiAction(name, input, serial, packageName, {
        run: runDiag,
        uiRun: uiRun(serial),
        ask,
        approval: uiApproval,
        sleep,
        outputMaxChars: config.outputMaxChars,
        sleepBudgetMs
      });
    }
    if (APP_FILE_TOOLS.has(name)) {
      return runAppFileTool(name, input, serial, packageName, {
        run: wideRun,
        processRun,
        ask,
        approval: pullApproval,
        adbPath: config.adbPath,
        outputMaxChars: config.outputMaxChars
      });
    }
    const controlDeps = makeControlDeps(workspace, ask);
    if (name === "adb_launch_app")
      return launchApp({ serial, package: packageName }, controlDeps);
    if (name === "adb_stop_app")
      return stopApp({ serial, package: packageName }, controlDeps);
    if (name === "adb_deploy") {
      if (!workspace) {
        return {
          tool: "adb_deploy",
          ok: false,
          serial,
          package: packageName,
          message: "No workspace root is active. Pass the workspace argument to locate and install debug APKs."
        };
      }
      return runDeploy(input, serial, packageName, {
        targets: targetApi(workspace),
        repoRoot: async () => workspace,
        ask,
        install: (apk) => installApk({ serial, package: packageName, path: apk }, controlDeps),
        clearLogcat: async () => {
          const result = await runDiag(["logcat", "-c"], serial);
          return { ok: result.ok, message: result.ok ? undefined : result.error ?? result.stderr };
        },
        launch: () => launchApp({ serial, package: packageName }, controlDeps),
        waitForPid: async () => {
          let slept = 0;
          while (true) {
            const pid = await runDiag(["shell", "pidof", packageName], serial);
            if (pid.ok && pid.stdout.trim())
              return true;
            if (slept + 500 > Math.min(5000, sleepBudgetMs))
              return false;
            await sleep(500);
            slept += 500;
          }
        },
        follow: async (tags) => {
          try {
            await startFollow(serial, packageName, tags);
            return { ok: true };
          } catch (error) {
            return { ok: false, message: error instanceof Error ? error.message : String(error) };
          }
        }
      });
    }
    if (INTERACTION_TOOLS.has(name)) {
      const result = await runInteraction(name, input, serial, packageName, {
        run: runDiag,
        focusRun: wideRun,
        processRun,
        ask,
        approval: uiApproval,
        outputMaxChars: config.outputMaxChars,
        adbPath: config.adbPath
      });
      if (name === "adb_capture_screen" && result.path) {
        trackCapturePath(result.path);
      }
      return result;
    }
    throw new Error(`Unknown Android ADB tool: ${name}`);
  }
  async function runAppTool(name, input) {
    const explicitWorkspace = typeof input.workspace === "string" ? input.workspace : undefined;
    const workspace = await workspaceResolver.resolve(explicitWorkspace);
    if (name === "app_get_state") {
      let devices = [];
      try {
        devices = await listDevices();
      } catch {
        devices = [];
      }
      const persisted = await storedTargets(workspace);
      const sessionSerial = await state.get("serial") ?? "";
      const sessionPackage = await state.get("package") ?? "";
      const available = devices.filter((d) => d.state === "device");
      const preferredSerial = sessionSerial || persisted.serial || config.defaultSerial;
      let activeSerial = null;
      if (preferredSerial && available.some((d) => d.serial === preferredSerial)) {
        activeSerial = preferredSerial;
      } else {
        activeSerial = chooseDevice(devices, config.defaultSerial, persisted.serial ?? "").selected?.serial ?? null;
      }
      let variants = [];
      let installedPackages = [];
      if (workspace) {
        const resolvedVariants = await resolveCurrentRepoVariants(config.appIdOverride, targetApi(workspace));
        if (Array.isArray(resolvedVariants)) {
          variants = resolvedVariants;
        }
      } else if (activeSerial) {
        const pm = await runDiag(["shell", "pm", "list", "packages", "-3"], activeSerial);
        if (pm.ok) {
          installedPackages = parseInstalledPackages(pm.stdout);
        }
      }
      const uniqueVariantApps = [...new Set(variants.map((v) => v.applicationId))];
      const activePackage = sessionPackage || persisted.package || (uniqueVariantApps.length === 1 ? uniqueVariantApps[0] : "") || config.appIdOverride || null;
      const recordingActive = hasAnyRecording(await recordingStore.get(), activeSerial ?? undefined) || hasAnyRecording(await scrcpyStore.get(), activeSerial ?? undefined);
      let displaySize = null;
      if (activeSerial) {
        try {
          const wmRes = await runDiag(["shell", "wm", "size"], activeSerial);
          if (wmRes.ok) {
            const overrideMatch = /Override size:\s*(\d+)x(\d+)/i.exec(wmRes.stdout);
            const physicalMatch = /Physical size:\s*(\d+)x(\d+)/i.exec(wmRes.stdout);
            const chosen = overrideMatch ?? physicalMatch;
            if (chosen) {
              const w = Number.parseInt(chosen[1], 10);
              const h = Number.parseInt(chosen[2], 10);
              if (w > 0 && h > 0) {
                displaySize = { width: w, height: h };
              }
            }
          }
        } catch {
          displaySize = null;
        }
      }
      return {
        ok: true,
        devices,
        serial: activeSerial,
        package: activePackage,
        displaySize,
        workspace,
        workspaceMode: workspace ? "workspace" : "global",
        variants,
        installedPackages,
        recordingActive,
        wsPort: wsServer?.port ?? null
      };
    }
    if (name === "app_select_target") {
      const next = {};
      if (typeof input.serial === "string" && input.serial.trim()) {
        const validSerial = validateSerialFormat(input.serial);
        await state.set("serial", validSerial);
        next.serial = validSerial;
      }
      if (typeof input.package === "string" && input.package.trim()) {
        const validPkg = requirePackage({ package: input.package }, "");
        await state.set("package", validPkg);
        next.package = validPkg;
      }
      await persistTargets(workspace, next);
      const finalSerial = next.serial ?? (await state.get("serial") || null);
      const finalPkg = next.package ?? (await state.get("package") || null);
      if (next.serial) {
        wsServer?.broadcastDeviceState(next.serial, "selected");
      }
      return {
        ok: true,
        serial: finalSerial,
        package: finalPkg,
        workspace
      };
    }
    if (name === "app_get_ui_tree") {
      const serial = await resolveSerial(input, workspace);
      let packageName = "";
      try {
        packageName = await resolvePackage(input, workspace);
      } catch (err) {
        if (workspace)
          throw err;
        const focusProbe = await wideRun([...FOCUS_ARGV], serial);
        packageName = focusProbe.ok ? focusedPackage(focusProbe.stdout) ?? "" : "";
        if (!packageName)
          throw err;
      }
      const capture = await captureUiXml(packageName, uiRun(serial));
      if (!capture.ok) {
        return {
          ok: false,
          tool: "app_get_ui_tree",
          serial,
          package: packageName,
          message: capture.message
        };
      }
      const nodes = parseUiHierarchy(capture.xml, packageName);
      const dims = parseUiScreenDimensions(capture.xml);
      const filter = typeof input.filter === "string" ? input.filter : "";
      const projection = projectUiXmlBounded(capture.xml, filter ? config.outputMaxChars * 4 : config.outputMaxChars, packageName);
      let summary = projection.tree;
      let partial = projection.truncated || capture.truncated;
      if (filter) {
        let regex;
        try {
          regex = new RegExp(filter, "i");
        } catch {
          return {
            ok: false,
            tool: "app_get_ui_tree",
            serial,
            package: packageName,
            message: `Invalid filter: ${filter}`
          };
        }
        const filtered = summary.split(`
`).filter((line) => regex.test(line)).join(`
`);
        summary = filtered.slice(0, config.outputMaxChars);
        partial = partial || filtered.length > summary.length;
      }
      return {
        ok: true,
        serial,
        package: packageName,
        ...dims ? { width: dims.width, height: dims.height } : {},
        nodes,
        summary,
        partial
      };
    }
    if (name === "app_device_action") {
      const action = String(input.action ?? "");
      const serial = await resolveSerial(input, workspace);
      if (action === "tap") {
        const x = validateCoord(input.x, "x");
        const y = validateCoord(input.y, "y");
        const res = await runDiag(["shell", "input", "tap", String(x), String(y)], serial);
        if (!res.ok) {
          return {
            ok: false,
            tool: "app_device_action",
            action,
            serial,
            message: redact(res.stderr || res.error || "Tap failed.")
          };
        }
        return { ok: true, action, serial, x, y };
      }
      if (action === "swipe") {
        const x = validateCoord(input.x, "x");
        const y = validateCoord(input.y, "y");
        const x2 = validateCoord(input.x2, "x2");
        const y2 = validateCoord(input.y2, "y2");
        let durationMs = 300;
        if (input.durationMs !== undefined) {
          if (typeof input.durationMs !== "number" || !Number.isFinite(input.durationMs) || input.durationMs < 1 || input.durationMs > 1e4) {
            throw new Error("durationMs must be between 1 and 10000.");
          }
          durationMs = Math.round(input.durationMs);
        }
        const res = await runDiag(["shell", "input", "swipe", String(x), String(y), String(x2), String(y2), String(durationMs)], serial);
        if (!res.ok) {
          return {
            ok: false,
            tool: "app_device_action",
            action,
            serial,
            message: redact(res.stderr || res.error || "Swipe failed.")
          };
        }
        return { ok: true, action, serial, points: [x, y, x2, y2], durationMs };
      }
      if (action === "key") {
        const rawKey = typeof input.key === "string" ? input.key.trim().toUpperCase() : "";
        if (!rawKey || !/^[A-Z0-9_]{1,32}$/.test(rawKey)) {
          throw new Error("key must be a valid 1-32 character uppercase key identifier.");
        }
        const code = PANEL_KEY_CODES[rawKey];
        const keyArg = code !== undefined ? String(code) : `KEYCODE_${rawKey}`;
        const res = await runDiag(["shell", "input", "keyevent", keyArg], serial);
        if (!res.ok) {
          return {
            ok: false,
            tool: "app_device_action",
            action,
            serial,
            message: redact(res.stderr || res.error || "Key event failed.")
          };
        }
        return { ok: true, action, serial, key: rawKey };
      }
      if (action === "text") {
        const rawText = typeof input.text === "string" ? input.text : "";
        if (rawText.length < 1 || rawText.length > 500) {
          throw new Error("text must be between 1 and 500 characters.");
        }
        const quoted = encodeAdbInputText(rawText);
        if (!quoted) {
          return { ok: true, action, serial, skipped: true };
        }
        const res = await runDiag(["shell", "input", "text", quoted], serial);
        if (!res.ok) {
          return {
            ok: false,
            tool: "app_device_action",
            action,
            serial,
            message: redact(res.stderr || res.error || "Text input failed.")
          };
        }
        return { ok: true, action, serial, length: rawText.length };
      }
      if (action === "screenshot") {
        return runDirectScreenshot(serial);
      }
      if (action === "clear_logcat") {
        return clearLogcat(serial, autoApproveAsk, runDiag);
      }
      if (action === "set_screen") {
        const screenArgs = input.screen && typeof input.screen === "object" && !Array.isArray(input.screen) ? input.screen : {};
        return runDeviceStateTool("adb_set_screen", screenArgs, serial, {
          run: wideRun,
          ask: autoApproveAsk,
          sleep,
          restore: deviceRestoreStore
        });
      }
      if (action === "set_connectivity") {
        const connArgs = input.connectivity && typeof input.connectivity === "object" && !Array.isArray(input.connectivity) ? input.connectivity : {};
        return runDeviceStateTool("adb_set_connectivity", connArgs, serial, {
          run: wideRun,
          ask: autoApproveAsk,
          sleep,
          restore: deviceRestoreStore
        });
      }
      if (action === "record_start") {
        let pkg = "";
        try {
          pkg = await resolvePackage(input, workspace);
        } catch {
          const focusProbe = await wideRun([...FOCUS_ARGV], serial);
          pkg = (focusProbe.ok ? focusedPackage(focusProbe.stdout) : null) || "com.android.systemui";
        }
        await wsServer?.pauseForRecording(serial);
        try {
          const res = await runScrcpy("adb_scrcpy_record_start", { ...input, allowSystemUi: true }, serial, pkg, makeScrcpyDeps(autoApproveAsk));
          if (!res.ok) {
            await resumeIfNoActiveRecording(serial);
          }
          return res;
        } catch (err) {
          await resumeIfNoActiveRecording(serial);
          throw err;
        }
      }
      if (action === "record_stop") {
        try {
          if (hasAnyRecording(await scrcpyStore.get(), serial)) {
            return await runScrcpy("adb_scrcpy_record_stop", {}, serial, "", makeScrcpyDeps(autoApproveAsk));
          }
          if (hasAnyRecording(await recordingStore.get(), serial)) {
            return await runScreenrecord("adb_screenrecord_stop", {}, serial, "", makeScreenrecordDeps(autoApproveAsk));
          }
          return {
            ok: false,
            tool: "app_device_action",
            action,
            serial,
            message: "No active recording found on this device."
          };
        } finally {
          await resumeIfNoActiveRecording(serial);
        }
      }
      const packageName = await resolvePackage(input, workspace);
      const controlDeps = makeControlDeps(workspace, autoApproveAsk);
      if (action === "launch")
        return launchApp({ serial, package: packageName }, controlDeps);
      if (action === "stop")
        return stopApp({ serial, package: packageName }, controlDeps);
      if (action === "deploy") {
        if (!workspace) {
          return {
            ok: false,
            tool: "app_device_action",
            action,
            serial,
            package: packageName,
            message: "No workspace root is active. Deploy requires a workspace with built APKs."
          };
        }
        return runDeploy(input, serial, packageName, {
          targets: targetApi(workspace),
          repoRoot: async () => workspace,
          ask: autoApproveAsk,
          install: (apk) => installApk({ serial, package: packageName, path: apk }, controlDeps),
          clearLogcat: async () => {
            const result = await runDiag(["logcat", "-c"], serial);
            return { ok: result.ok, message: result.ok ? undefined : result.error ?? result.stderr };
          },
          launch: () => launchApp({ serial, package: packageName }, controlDeps)
        });
      }
      throw new Error(`Unsupported panel action: ${action}`);
    }
    if (name === "app_screen_frame") {
      const serial = await resolveSerial(input, workspace);
      const raw = await execRaw([config.adbPath, "-s", serial, "exec-out", "screencap", "-p"], {
        timeoutMs: 1e4
      });
      if (!raw.ok || raw.stdout.byteLength === 0) {
        return {
          ok: false,
          tool: "app_screen_frame",
          serial,
          message: redact(raw.stderr || "Failed to capture PNG screen frame.")
        };
      }
      const dims = parsePngDimensions(raw.stdout);
      return {
        ok: true,
        mimeType: "image/png",
        width: dims?.width ?? 0,
        height: dims?.height ?? 0,
        dataBase64: Buffer.from(raw.stdout).toString("base64")
      };
    }
    if (name === "app_logcat_poll") {
      const serial = await resolveSerial(input, workspace);
      const boundedLines = Math.max(1, Math.min(500, Number.isFinite(Number(input.lines)) ? Math.floor(Number(input.lines)) : 100));
      const level = typeof input.level === "string" ? input.level : "V";
      if (!VALID_LOG_LEVELS.has(level)) {
        throw new Error(`Invalid logcat level: ${String(input.level)}.`);
      }
      const tags = Array.isArray(input.tags) ? input.tags.filter((t) => typeof t === "string" && t.length > 0) : [];
      if (tags.length > 0)
        validateFilterspecs(tags);
      let packageName = "";
      if (typeof input.package === "string" && input.package.trim()) {
        packageName = requirePackage({ package: input.package }, "");
      } else {
        const sessionPkg = await state.get("package") ?? "";
        const persisted = await storedTargets(workspace);
        const candidate = sessionPkg || persisted.package || "";
        if (candidate)
          packageName = requirePackage({ package: candidate }, "");
      }
      if (packageName) {
        const snap = await snapshotLogcat(serial, packageName, boundedLines, wideRun, 500, config.outputMaxChars, level, "", tags, true);
        return {
          ok: true,
          serial,
          package: packageName,
          lines: snap.lines ? snap.lines.split(`
`).filter(Boolean) : [],
          partial: snap.partial
        };
      }
      const argv = ["logcat", "-v", "threadtime", "-d", "-t", String(Math.max(boundedLines, 500))];
      if (tags.length > 0)
        argv.push("-s", ...tags);
      const raw = await wideRun(argv, serial);
      if (!raw.ok) {
        return {
          ok: false,
          tool: "app_logcat_poll",
          serial,
          message: redact(raw.error ?? (raw.stderr || "logcat poll failed"))
        };
      }
      const filtered = raw.stdout.split(/\r?\n/).filter((line) => {
        if (!line.trim())
          return false;
        if (level === "V")
          return true;
        const prio = parseThreadtimePriority(line);
        return prio !== null && PRIORITY_RANK[prio] >= PRIORITY_RANK[level];
      }).slice(-boundedLines).map((line) => redact(line));
      return {
        ok: true,
        serial,
        package: null,
        lines: filtered,
        partial: raw.isStdoutTruncated
      };
    }
    if (name === "app_save_annotated_screenshot") {
      if (typeof input.serial === "string" && input.serial.trim()) {
        validateSerialFormat(input.serial);
      }
      const rawBase64 = typeof input.pngBase64 === "string" ? input.pngBase64.trim() : "";
      if (!rawBase64) {
        return {
          ok: false,
          tool: "app_save_annotated_screenshot",
          message: "pngBase64 is required."
        };
      }
      const stripped = rawBase64.replace(/^data:image\/png;base64,/i, "").replace(/\s+/g, "");
      const MAX_ANNOTATED_BYTES = 8 * 1024 * 1024;
      const maxBase64Chars = Math.ceil(MAX_ANNOTATED_BYTES * 4 / 3) + 4;
      if (stripped.length === 0 || stripped.length > maxBase64Chars) {
        return {
          ok: false,
          tool: "app_save_annotated_screenshot",
          message: "Annotated PNG exceeds 8 MiB limit or is empty."
        };
      }
      if (stripped.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) {
        return {
          ok: false,
          tool: "app_save_annotated_screenshot",
          message: "Invalid base64 PNG payload."
        };
      }
      const bytes = Buffer.from(stripped, "base64");
      if (bytes.byteLength < 8 || bytes.byteLength > MAX_ANNOTATED_BYTES) {
        return {
          ok: false,
          tool: "app_save_annotated_screenshot",
          message: "Annotated PNG decoded size must be between 8 bytes and 8 MiB."
        };
      }
      const PNG_MAGIC = [137, 80, 78, 71, 13, 10, 26, 10];
      for (let i = 0;i < PNG_MAGIC.length; i += 1) {
        if (bytes[i] !== PNG_MAGIC[i]) {
          return {
            ok: false,
            tool: "app_save_annotated_screenshot",
            message: "Invalid PNG magic header."
          };
        }
      }
      const dir = await mkdtemp(join5(tmpdir(), "android-adb-annotated-"));
      try {
        await chmod(dir, 448);
        const filePath = join5(dir, "annotated.png");
        await writeFile2(filePath, bytes, { mode: 384 });
        trackedCaptureDirs.add(dir);
        return {
          ok: true,
          path: filePath,
          bytes: bytes.byteLength
        };
      } catch (err) {
        await rm(dir, { recursive: true, force: true }).catch(() => {});
        throw err;
      }
    }
    throw new Error(`Unknown app tool: ${name}`);
  }
  const coreSchemas = [
    ...diagnosticToolSchemas,
    logcatWaitToolSchema,
    ...controlToolSchemas,
    deployToolSchema,
    ...interactionToolSchemas,
    ...uiActionToolSchemas,
    ...appFileToolSchemas,
    ...deviceStateToolSchemas,
    ...screenrecordToolSchemas,
    ...scrcpyToolSchemas
  ].map((schema) => ({
    name: schema.name,
    description: schema.description,
    inputSchema: schema.inputSchema,
    annotations: TOOL_ANNOTATIONS[schema.name] ?? {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false
    }
  }));
  const allTools = [openPanelSchema, ...coreSchemas, ...appToolSchemas];
  const appToolNames = new Set(appToolSchemas.map((t) => t.name));
  return {
    listTools() {
      return allTools;
    },
    async callTool(name, args) {
      const input = args && typeof args === "object" && !Array.isArray(args) ? args : {};
      try {
        const result = appToolNames.has(name) ? await runAppTool(name, input) : await runAgentTool(name, input);
        return toToolResult(result);
      } catch (error) {
        const message = redact(error instanceof Error ? error.message : String(error));
        const detail = message.slice(0, config.outputMaxChars);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ ok: false, tool: name, error: detail })
            }
          ],
          isError: true
        };
      }
    },
    async cleanup() {
      if (cleanedUp)
        return;
      cleanedUp = true;
      await followCapture.stop().catch(() => {});
      for (const dir of trackedCaptureDirs) {
        await rm(dir, { recursive: true, force: true }).catch(() => {});
      }
      trackedCaptureDirs.clear();
      await restoreAllDeviceState(runDiag, deviceRestoreStore).catch(() => {});
      await cleanupAllRecordings({ run: runDiag, sleep }, recordingStore).catch(() => {});
      await restoreAllDemoMode(runDiag, demoModeStore).catch(() => {});
      await cleanupAllScrcpy({ processRun, sleep }, scrcpyStore).catch(() => {});
    }
  };
}

// src/runtime/config.ts
import { homedir } from "os";
import { join as join6 } from "path";
function parseCliFlag(argv, flag) {
  for (let i = 0;i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === flag) {
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("--"))
        return next;
      return "";
    }
    if (arg.startsWith(`${flag}=`)) {
      return arg.slice(flag.length + 1);
    }
  }
  return;
}
function parsePositiveInt(raw, fallback, max) {
  if (!raw || !raw.trim())
    return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0)
    return fallback;
  return Math.max(1, Math.min(max, parsed));
}
function parseBoolFlag(raw) {
  if (!raw)
    return false;
  const normalized = raw.trim().toLowerCase();
  return normalized === "1" || normalized === "true";
}
function defaultDataDir(env) {
  const xdgDataHome = env.XDG_DATA_HOME?.trim();
  if (xdgDataHome)
    return join6(xdgDataHome, "android-adb-mcp");
  const home = env.HOME?.trim() || homedir();
  return join6(home, ".local", "share", "android-adb-mcp");
}
function loadConfig(argv = process.argv.slice(2), env = process.env) {
  const cliDataDir = parseCliFlag(argv, "--data-dir");
  const cliWorkspace = parseCliFlag(argv, "--workspace");
  return {
    adbPath: env.ADB_PATH?.trim() || "adb",
    defaultSerial: env.ADB_DEFAULT_SERIAL?.trim() || "",
    logcatLines: parsePositiveInt(env.ADB_LOGCAT_LINES, 200, 5000),
    outputMaxChars: parsePositiveInt(env.ADB_OUTPUT_MAX_CHARS, 8000, 1e6),
    appIdOverride: env.ADB_APP_ID_OVERRIDE?.trim() || "",
    scrcpyServerPath: env.SCRCPY_SERVER_PATH?.trim() || "",
    workspace: (cliWorkspace !== undefined ? cliWorkspace : env.ADB_WORKSPACE)?.trim() || "",
    dataDir: (cliDataDir !== undefined ? cliDataDir : env.ADB_DATA_DIR)?.trim() || defaultDataDir(env),
    skipInternalConfirm: parseBoolFlag(env.ADB_SKIP_INTERNAL_CONFIRM),
    appHtmlPath: env.ADB_APP_HTML?.trim() || ""
  };
}

// src/stream/ws-server.ts
import { randomBytes as randomBytes2, timingSafeEqual } from "crypto";

// src/stream/logcat-stream.ts
var PRIORITY_RANK2 = {
  V: 0,
  D: 1,
  I: 2,
  W: 3,
  E: 4,
  F: 5
};
var DEFAULT_BATCH_INTERVAL_MS = 100;
var DEFAULT_MAX_BATCH_LINES = 100;
var DEFAULT_MAX_LINE_LENGTH = 4096;
var DEFAULT_PID_POLL_INTERVAL_MS = 1000;
var sdkVersionCache = new Map;
function isAdbDeviceFatalError(stderr) {
  return /(?:device\s+['"]?[^'"]+['"]?\s+not found|device offline|device unauthorized|no devices\/emulators found)/i.test(stderr);
}
function capLine(line, maxLen) {
  if (line.length <= maxLen)
    return line;
  return `${line.slice(0, maxLen)}\u2026`;
}
function startLiveLogcatStream(options, callbacks, deps = {}) {
  const serial = options.serial.trim();
  if (!serial) {
    throw new Error("Logcat stream requires a non-empty serial.");
  }
  const packageName = options.packageName?.trim() ? requirePackage({ package: options.packageName.trim() }, "") : "";
  const tags = options.tags ? [...options.tags] : [];
  if (tags.length > 0) {
    validateFilterspecs(tags);
  }
  const level = options.level ?? "V";
  if (!(level in PRIORITY_RANK2)) {
    throw new Error(`Invalid logcat level: ${String(level)}.`);
  }
  const adbPath = deps.adbPath ?? "adb";
  const processRun = deps.processRun ?? createBunProcessRun();
  const spawn = deps.spawn ?? createBunLogcatSpawn();
  const batchIntervalMs = Math.max(10, deps.batchIntervalMs ?? DEFAULT_BATCH_INTERVAL_MS);
  const maxBatchLines = Math.max(1, deps.maxBatchLines ?? DEFAULT_MAX_BATCH_LINES);
  const maxLineLength = Math.max(64, deps.maxLineLength ?? DEFAULT_MAX_LINE_LENGTH);
  const pidPollIntervalMs = Math.max(100, deps.pidPollIntervalMs ?? DEFAULT_PID_POLL_INTERVAL_MS);
  let stopped = false;
  let activeProc = null;
  let activeIterator = null;
  let flushTimer = null;
  let pidTimer = null;
  let pendingPidWakeup = null;
  let batch = [];
  let doneResolve;
  const donePromise = new Promise((resolve) => {
    doneResolve = resolve;
  });
  const clearFlushTimer = () => {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
  };
  const clearPidTimer = () => {
    if (pidTimer) {
      clearTimeout(pidTimer);
      pidTimer = null;
    }
    if (pendingPidWakeup) {
      const wake = pendingPidWakeup;
      pendingPidWakeup = null;
      wake();
    }
  };
  const flush = () => {
    clearFlushTimer();
    if (batch.length === 0)
      return;
    const out = batch;
    batch = [];
    callbacks.onBatch(out);
  };
  const scheduleFlush = () => {
    if (flushTimer || stopped)
      return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      flush();
    }, batchIntervalMs);
    if (typeof flushTimer.unref === "function")
      flushTimer.unref();
  };
  const pushLine = (rawLine, pid, sdkLevel) => {
    const line = rawLine.replace(/\r$/, "");
    if (!line.trim())
      return;
    if (pid && sdkLevel < 24) {
      if (parseThreadtimePid(line, pid) !== line)
        return;
    }
    if (level !== "V") {
      const prio = parseThreadtimePriority(line);
      if (prio === null || PRIORITY_RANK2[prio] < PRIORITY_RANK2[level]) {
        return;
      }
    }
    const sanitized = capLine(redact(line), maxLineLength);
    batch.push(sanitized);
    if (batch.length >= maxBatchLines) {
      flush();
    } else {
      scheduleFlush();
    }
  };
  const waitPidInterval = () => new Promise((resolve) => {
    if (stopped) {
      resolve();
      return;
    }
    pendingPidWakeup = resolve;
    pidTimer = setTimeout(() => {
      pidTimer = null;
      if (pendingPidWakeup === resolve) {
        pendingPidWakeup = null;
      }
      resolve();
    }, pidPollIntervalMs);
    if (typeof pidTimer.unref === "function")
      pidTimer.unref();
  });
  const resolveSdkLevel = async () => {
    const cached = sdkVersionCache.get(serial);
    if (cached !== undefined)
      return cached;
    try {
      const res = await processRun([adbPath, "-s", serial, "shell", "getprop", "ro.build.version.sdk"], { timeoutMs: 3000 });
      if ((res.exitCode ?? res.code ?? 1) === 0) {
        const parsed = Number.parseInt((res.stdout ?? "").trim(), 10);
        if (Number.isFinite(parsed) && parsed > 0) {
          sdkVersionCache.set(serial, parsed);
          return parsed;
        }
      }
    } catch {}
    return 34;
  };
  const resolvePid = async () => {
    while (!stopped) {
      let res;
      try {
        res = await processRun([adbPath, "-s", serial, "shell", "pidof", packageName], { timeoutMs: 5000 });
      } catch (err) {
        if (!stopped) {
          callbacks.onError?.(redact(err instanceof Error ? err.message : String(err)));
        }
        return null;
      }
      if (stopped)
        return null;
      const stderr = res.stderr ?? "";
      if ((res.exitCode ?? res.code ?? 1) !== 0 && isAdbDeviceFatalError(stderr)) {
        callbacks.onError?.(redact(stderr.trim() || `Device ${serial} unavailable.`));
        return null;
      }
      const pid = (res.stdout ?? "").trim().split(/\s+/)[0] ?? "";
      if (pid && /^\d+$/.test(pid)) {
        return pid;
      }
      await waitPidInterval();
    }
    return null;
  };
  (async () => {
    try {
      let pid = null;
      let sdkLevel = 34;
      if (packageName) {
        pid = await resolvePid();
        if (stopped || !pid)
          return;
        sdkLevel = await resolveSdkLevel();
        if (stopped)
          return;
      }
      const argv = [adbPath, "-s", serial, "logcat", "-v", "threadtime"];
      if (pid && sdkLevel >= 24) {
        argv.push(`--pid=${pid}`);
      }
      if (tags.length > 0) {
        argv.push("-s", ...tags);
      }
      const proc = spawn(argv);
      activeProc = proc;
      const iterator = proc[Symbol.asyncIterator]();
      activeIterator = iterator;
      let carry = "";
      while (!stopped) {
        const next = await iterator.next();
        if (stopped || next.done)
          break;
        carry += next.value;
        const lines = carry.split(`
`);
        carry = lines.pop() ?? "";
        for (const line of lines) {
          if (stopped)
            break;
          pushLine(line, pid, sdkLevel);
        }
      }
      if (!stopped && carry.trim()) {
        pushLine(carry, pid, sdkLevel);
      }
      flush();
    } catch (error) {
      if (!stopped) {
        callbacks.onError?.(redact(error instanceof Error ? error.message : String(error)));
      }
    } finally {
      clearFlushTimer();
      clearPidTimer();
      activeIterator = null;
      activeProc = null;
      doneResolve();
    }
  })();
  return {
    async stop() {
      if (!stopped) {
        stopped = true;
        clearPidTimer();
        flush();
        const proc = activeProc;
        const iterator = activeIterator;
        activeProc = null;
        activeIterator = null;
        try {
          proc?.kill?.("SIGTERM");
        } catch {}
        try {
          await iterator?.return?.();
        } catch {}
      }
      await donePromise;
    }
  };
}

// src/stream/scrcpy-stream.ts
import { randomBytes } from "crypto";
import { access } from "fs/promises";
import { createConnection } from "net";
var DEFAULT_SCRCPY_SERVER_CANDIDATES = [
  "/usr/share/scrcpy/scrcpy-server",
  "/usr/local/share/scrcpy/scrcpy-server",
  "/opt/homebrew/share/scrcpy/scrcpy-server"
];
var DEVICE_SERVER_PATH = "/data/local/tmp/scrcpy-server-mcp.jar";
var MAX_PNG_CAPTURE_BYTES = 16 * 1024 * 1024;
async function defaultFileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}
function defaultSleep2(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    if (typeof timer.unref === "function")
      timer.unref();
  });
}
function defaultSpawnBackground(argv) {
  const proc = Bun.spawn(argv, {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe"
  });
  let stderrTail = "";
  const drain = (stream, captureTail) => {
    if (!stream)
      return;
    const reader = stream.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: false });
    (async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done)
            break;
          if (captureTail && value) {
            stderrTail = (stderrTail + decoder.decode(value, { stream: true })).slice(-1024);
          }
        }
      } catch {} finally {
        reader.releaseLock();
      }
    })();
  };
  drain(proc.stdout, false);
  drain(proc.stderr, true);
  return {
    kill: (signal = "SIGTERM") => {
      try {
        proc.kill(signal);
      } catch {}
    },
    exited: proc.exited,
    getStderrTail: () => stderrTail.trim()
  };
}
function defaultConnectTcp(port, host) {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ port, host });
    let settled = false;
    const onConnect = () => {
      if (settled)
        return;
      settled = true;
      socket.removeListener("error", onEarlyError);
      socket.setNoDelay(true);
      resolve({
        onData(cb) {
          socket.on("data", (chunk) => {
            cb(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
          });
        },
        onClose(cb) {
          socket.on("close", cb);
        },
        onError(cb) {
          socket.on("error", cb);
        },
        destroy() {
          if (!socket.destroyed)
            socket.destroy();
        }
      });
    };
    const onEarlyError = (err) => {
      if (settled)
        return;
      settled = true;
      socket.removeListener("connect", onConnect);
      if (!socket.destroyed)
        socket.destroy();
      reject(err);
    };
    socket.once("connect", onConnect);
    socket.once("error", onEarlyError);
  });
}
async function defaultExecRaw2(argv, options) {
  const proc = Bun.spawn(argv, {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe"
  });
  const killProc = () => {
    try {
      proc.kill("SIGKILL");
    } catch {}
  };
  if (options.signal?.aborted) {
    killProc();
    return { ok: false, stdout: new Uint8Array(0), stderr: "aborted" };
  }
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    killProc();
  }, Math.max(100, options.timeoutMs));
  if (typeof timer.unref === "function")
    timer.unref();
  options.signal?.addEventListener("abort", killProc, { once: true });
  try {
    const readBytes = async (stream, limit) => {
      if (!stream)
        return new Uint8Array(0);
      const reader = stream.getReader();
      const chunks = [];
      let total = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done)
            break;
          if (!value || value.byteLength === 0)
            continue;
          if (total + value.byteLength > limit) {
            killProc();
            return new Uint8Array(0);
          }
          chunks.push(value);
          total += value.byteLength;
        }
      } catch {
        return new Uint8Array(0);
      } finally {
        reader.releaseLock();
      }
      const out = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return out;
    };
    const [exitCode, stdout, stderrBytes] = await Promise.all([
      proc.exited,
      readBytes(proc.stdout, MAX_PNG_CAPTURE_BYTES),
      readBytes(proc.stderr, 8192)
    ]);
    const stderr = new TextDecoder("utf-8", { fatal: false }).decode(stderrBytes).trim();
    return {
      ok: !timedOut && !options.signal?.aborted && exitCode === 0,
      stdout,
      stderr
    };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", killProc);
  }
}
async function discoverScrcpyServer(envPath = process.env.SCRCPY_SERVER_PATH, fileExists = defaultFileExists) {
  const candidates = [];
  if (envPath?.trim())
    candidates.push(envPath.trim());
  for (const path of DEFAULT_SCRCPY_SERVER_CANDIDATES) {
    if (!candidates.includes(path))
      candidates.push(path);
  }
  for (const candidate of candidates) {
    if (await fileExists(candidate))
      return candidate;
  }
  return null;
}
async function detectScrcpyVersion(processRun, scrcpyPath = "scrcpy") {
  try {
    const out = await processRun([scrcpyPath, "--version"], { timeoutMs: 3000 });
    if ((out.exitCode ?? out.code ?? 1) !== 0)
      return null;
    const match = /^scrcpy\s+([0-9]+\.[0-9]+(?:\.[0-9]+)?)/m.exec(out.stdout ?? "");
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}
function generateScid() {
  const value = randomBytes(4).readUInt32BE(0) & 2147483647;
  return value.toString(16).padStart(8, "0");
}
function clampInt(value, fallback, min, max) {
  if (typeof value !== "number" || !Number.isFinite(value))
    return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}
function startPngScreencapStream(options, callbacks, deps = {}) {
  const adbPath = deps.adbPath ?? "adb";
  const execRaw = deps.execRaw ?? defaultExecRaw2;
  const sleep = deps.sleep ?? defaultSleep2;
  const fps = clampInt(options.pngFps, 3, 1, 15);
  const targetIntervalMs = deps.pngIntervalMs ?? Math.round(1000 / fps);
  let stopped = false;
  let lastWidth = 0;
  let lastHeight = 0;
  let consecutiveFailures = 0;
  let currentAbort = null;
  let doneResolve;
  const donePromise = new Promise((resolve) => {
    doneResolve = resolve;
  });
  (async () => {
    try {
      while (!stopped) {
        const startedAt = Date.now();
        const controller = new AbortController;
        currentAbort = controller;
        let result;
        try {
          result = await execRaw([adbPath, "-s", options.serial, "exec-out", "screencap", "-p"], { timeoutMs: 8000, signal: controller.signal });
        } catch (err) {
          result = {
            ok: false,
            stdout: new Uint8Array(0),
            stderr: err instanceof Error ? err.message : String(err)
          };
        } finally {
          if (currentAbort === controller)
            currentAbort = null;
        }
        if (stopped)
          break;
        const dims = result.ok ? parsePngDimensions(result.stdout) : null;
        if (dims) {
          consecutiveFailures = 0;
          if (dims.width !== lastWidth || dims.height !== lastHeight) {
            lastWidth = dims.width;
            lastHeight = dims.height;
            callbacks.onMeta({
              mode: "png",
              width: dims.width,
              height: dims.height
            });
          }
          if (!stopped) {
            callbacks.onFrame(encodePngWsFrame(result.stdout), { isKeyframe: true });
          }
        } else {
          consecutiveFailures += 1;
          if (consecutiveFailures >= 3) {
            const detail = result.stderr ? `: ${result.stderr}` : "";
            callbacks.onError(`PNG screencap failed on ${options.serial}${detail}`);
            break;
          }
        }
        if (stopped)
          break;
        const elapsed = Date.now() - startedAt;
        const delayMs = Math.max(10, targetIntervalMs - elapsed);
        await sleep(delayMs);
      }
    } finally {
      stopped = true;
      doneResolve();
    }
  })();
  return {
    async stop() {
      if (stopped) {
        await donePromise;
        return;
      }
      stopped = true;
      currentAbort?.abort();
      await donePromise;
    }
  };
}
function startScreenStream(options, callbacks, deps = {}) {
  const adbPath = deps.adbPath ?? "adb";
  const scrcpyPath = deps.scrcpyPath ?? "scrcpy";
  const processRun = deps.processRun ?? createBunProcessRun();
  const spawnBackground = deps.spawnBackground ?? defaultSpawnBackground;
  const connectTcp = deps.connectTcp ?? defaultConnectTcp;
  const fileExists = deps.fileExists ?? defaultFileExists;
  const sleep = deps.sleep ?? defaultSleep2;
  const maxSize = clampInt(options.maxSize, 720, 240, 4096);
  const maxFps = clampInt(options.maxFps, 30, 1, 120);
  const connectTimeoutMs = deps.connectTimeoutMs ?? 3000;
  const retryDelayMs = deps.retryDelayMs ?? 50;
  const handshakeTimeoutMs = deps.handshakeTimeoutMs ?? 3000;
  let stopped = false;
  let localPort = null;
  let serverProc = null;
  let activeSocket = null;
  let abortSocketWait = null;
  let pngFallbackHandle = null;
  let cleanupPromise = null;
  let handshakeTimer = null;
  let doneResolve;
  const donePromise = new Promise((resolve) => {
    doneResolve = resolve;
  });
  const clearHandshakeTimer = () => {
    if (handshakeTimer) {
      clearTimeout(handshakeTimer);
      handshakeTimer = null;
    }
  };
  const cleanupScrcpyResources = () => {
    const prev = cleanupPromise ?? Promise.resolve();
    const next = prev.catch(() => {}).then(async () => {
      clearHandshakeTimer();
      const socket = activeSocket;
      activeSocket = null;
      if (socket) {
        try {
          socket.destroy();
        } catch {}
      }
      const proc = serverProc;
      serverProc = null;
      if (proc) {
        try {
          proc.kill("SIGTERM");
        } catch {}
      }
      const port = localPort;
      localPort = null;
      if (port !== null) {
        try {
          await processRun([adbPath, "-s", options.serial, "forward", "--remove", `tcp:${port}`], {
            timeoutMs: 3000
          });
        } catch {}
      }
    });
    cleanupPromise = next;
    return next;
  };
  const startFallback = () => {
    if (stopped || pngFallbackHandle)
      return;
    pngFallbackHandle = startPngScreencapStream({ serial: options.serial, pngFps: options.pngFps }, callbacks, deps);
  };
  (async () => {
    let fallbackStarted = false;
    try {
      if (options.forcePng) {
        startFallback();
        fallbackStarted = true;
        return;
      }
      const serverPath = await discoverScrcpyServer(deps.scrcpyServerPath ?? process.env.SCRCPY_SERVER_PATH, fileExists);
      if (stopped)
        return;
      const version = deps.scrcpyVersion?.trim() || (serverPath ? await detectScrcpyVersion(processRun, scrcpyPath) : null);
      if (stopped)
        return;
      if (!serverPath || !version) {
        startFallback();
        fallbackStarted = true;
        return;
      }
      const pushResult = await processRun([adbPath, "-s", options.serial, "push", serverPath, DEVICE_SERVER_PATH], { timeoutMs: 15000 });
      if (stopped)
        return;
      if ((pushResult.exitCode ?? pushResult.code ?? 1) !== 0) {
        startFallback();
        fallbackStarted = true;
        return;
      }
      const scid = generateScid();
      const forwardResult = await processRun([adbPath, "-s", options.serial, "forward", "tcp:0", `localabstract:scrcpy_${scid}`], { timeoutMs: 5000 });
      const parsedPort = Number.parseInt((forwardResult.stdout ?? "").trim(), 10);
      if ((forwardResult.exitCode ?? forwardResult.code ?? 1) === 0 && Number.isFinite(parsedPort) && parsedPort > 0 && parsedPort <= 65535) {
        localPort = parsedPort;
      }
      if (stopped)
        return;
      if (localPort === null) {
        startFallback();
        fallbackStarted = true;
        return;
      }
      let serverExited = false;
      serverProc = spawnBackground([
        adbPath,
        "-s",
        options.serial,
        "shell",
        `CLASSPATH=${DEVICE_SERVER_PATH}`,
        "app_process",
        "/",
        "com.genymobile.scrcpy.Server",
        version,
        `scid=${scid}`,
        "tunnel_forward=true",
        "audio=false",
        "control=false",
        "video_codec=h264",
        `max_size=${maxSize}`,
        `max_fps=${maxFps}`
      ]);
      serverProc.exited.then(() => {
        serverExited = true;
      }, () => {
        serverExited = true;
      });
      let hasEmittedVideo = false;
      const deadline = Date.now() + connectTimeoutMs;
      while (!stopped && !serverExited && Date.now() < deadline) {
        let socket;
        try {
          socket = await connectTcp(localPort, "127.0.0.1");
        } catch {
          if (stopped || serverExited)
            break;
          await sleep(retryDelayMs);
          continue;
        }
        if (stopped) {
          socket.destroy();
          return;
        }
        activeSocket = socket;
        const majorVersion = Number.parseInt(version.split(".")[0] ?? "0", 10);
        const parser = new ScrcpyVideoParser({
          protocol: Number.isFinite(majorVersion) && majorVersion >= 5 ? "v5" : "legacy"
        });
        let receivedAnyBytes = false;
        let streamWidth = 0;
        let streamHeight = 0;
        let emittedMeta = false;
        let latestCodec = "avc1.640028";
        const socketOutcome = await new Promise((resolve) => {
          let settled = false;
          const finish = (outcome) => {
            if (settled)
              return;
            settled = true;
            abortSocketWait = null;
            clearHandshakeTimer();
            resolve(outcome);
          };
          abortSocketWait = () => finish("stopped");
          handshakeTimer = setTimeout(() => {
            if (!hasEmittedVideo) {
              socket.destroy();
              finish("fallback");
            }
          }, handshakeTimeoutMs);
          if (typeof handshakeTimer.unref === "function")
            handshakeTimer.unref();
          socket.onData((chunk) => {
            if (stopped || settled)
              return;
            if (chunk.byteLength > 0)
              receivedAnyBytes = true;
            try {
              const events = parser.push(chunk);
              for (const event of events) {
                if (event.type === "meta") {
                  if (event.meta.codecId !== SCRCPY_CODEC_H264 || event.meta.width <= 0 || event.meta.height <= 0) {
                    socket.destroy();
                    finish(hasEmittedVideo ? "error" : "fallback");
                    return;
                  }
                  const sizeChanged = streamWidth !== event.meta.width || streamHeight !== event.meta.height;
                  streamWidth = event.meta.width;
                  streamHeight = event.meta.height;
                  if (emittedMeta && sizeChanged) {
                    callbacks.onMeta({
                      mode: "h264",
                      width: streamWidth,
                      height: streamHeight,
                      codec: latestCodec
                    });
                  }
                } else if (event.type === "packet") {
                  const pkt = event.packet;
                  if (pkt.isConfig) {
                    const nextCodec = extractAvcCodecString(pkt.payload);
                    if (!emittedMeta || nextCodec !== latestCodec) {
                      latestCodec = nextCodec;
                      emittedMeta = true;
                      callbacks.onMeta({
                        mode: "h264",
                        width: streamWidth,
                        height: streamHeight,
                        codec: latestCodec
                      });
                    }
                  } else if (!emittedMeta) {
                    emittedMeta = true;
                    callbacks.onMeta({
                      mode: "h264",
                      width: streamWidth,
                      height: streamHeight,
                      codec: latestCodec
                    });
                  }
                  hasEmittedVideo = true;
                  clearHandshakeTimer();
                  callbacks.onFrame(encodeH264WsFrame(pkt), {
                    isConfig: pkt.isConfig,
                    isKeyframe: pkt.isKeyframe
                  });
                }
              }
            } catch {
              socket.destroy();
              finish(hasEmittedVideo ? "error" : "fallback");
            }
          });
          socket.onClose(() => {
            if (stopped) {
              finish("stopped");
            } else if (!receivedAnyBytes && !serverExited && Date.now() < deadline) {
              finish("retry");
            } else if (!hasEmittedVideo) {
              finish("fallback");
            } else {
              finish("error");
            }
          });
          socket.onError(() => {
            if (stopped) {
              finish("stopped");
            } else if (!receivedAnyBytes && !serverExited && Date.now() < deadline) {
              finish("retry");
            } else if (!hasEmittedVideo) {
              finish("fallback");
            } else {
              finish("error");
            }
          });
        });
        if (activeSocket === socket) {
          activeSocket = null;
        }
        socket.destroy();
        if (socketOutcome === "stopped" || stopped)
          return;
        if (socketOutcome === "retry") {
          await sleep(retryDelayMs);
          continue;
        }
        if (socketOutcome === "error") {
          const detail = serverProc?.getStderrTail?.();
          await cleanupScrcpyResources();
          callbacks.onError(`scrcpy stream terminated unexpectedly on ${options.serial}${detail ? `: ${detail}` : ""}`);
          return;
        }
        break;
      }
      if (stopped)
        return;
      if (!hasEmittedVideo) {
        await cleanupScrcpyResources();
        if (!stopped) {
          startFallback();
          fallbackStarted = true;
        }
      }
    } catch (error) {
      if (!stopped && !fallbackStarted) {
        await cleanupScrcpyResources();
        if (!stopped) {
          startFallback();
          fallbackStarted = true;
        }
      } else if (!stopped) {
        callbacks.onError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (!fallbackStarted) {
        await cleanupScrcpyResources();
      }
      doneResolve();
    }
  })();
  return {
    async stop() {
      if (stopped) {
        await donePromise;
        if (pngFallbackHandle)
          await pngFallbackHandle.stop();
        await cleanupScrcpyResources();
        return;
      }
      stopped = true;
      clearHandshakeTimer();
      abortSocketWait?.();
      if (pngFallbackHandle) {
        await pngFallbackHandle.stop();
      }
      await cleanupScrcpyResources();
      await donePromise;
    }
  };
}

// src/stream/ws-server.ts
var SERIAL_PATTERN2 = /^[A-Za-z0-9._:-]{1,128}$/;
var KEY_NAME_PATTERN = /^[A-Z0-9_]{1,32}$/;
var VALID_LOG_LEVELS2 = new Set(["V", "D", "I", "W", "E", "F"]);
function isValidLoopbackHost(hostHeader, port) {
  if (!hostHeader)
    return false;
  const normalized = hostHeader.trim().toLowerCase();
  return normalized === `127.0.0.1:${port}` || normalized === `localhost:${port}`;
}
function constantTimeTokenMatch(expected, provided) {
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length)
    return false;
  return timingSafeEqual(expectedBuf, providedBuf);
}
function sendJson(ws, payload) {
  try {
    if (ws.readyState === 1) {
      ws.sendText(JSON.stringify(payload));
    }
  } catch {}
}
function sendBinary(ws, bytes) {
  try {
    if (ws.readyState === 1) {
      ws.sendBinary(bytes);
    }
  } catch {}
}
function validateSerial(raw) {
  if (typeof raw !== "string") {
    throw new Error("Missing serial.");
  }
  const serial = raw.trim();
  if (!SERIAL_PATTERN2.test(serial)) {
    throw new Error("Invalid serial format.");
  }
  return serial;
}
function validateCoord2(value, field) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 16384) {
    throw new Error(`${field} must be a number between 0 and 16384.`);
  }
  return Math.round(value);
}
function parseInputMessage(raw) {
  const serial = validateSerial(raw.serial);
  const action = raw.action;
  if (action === "tap") {
    return {
      type: "input",
      serial,
      action: "tap",
      x: validateCoord2(raw.x, "x"),
      y: validateCoord2(raw.y, "y")
    };
  }
  if (action === "swipe") {
    let durationMs;
    if (raw.durationMs !== undefined) {
      if (typeof raw.durationMs !== "number" || !Number.isFinite(raw.durationMs) || raw.durationMs < 1 || raw.durationMs > 1e4) {
        throw new Error("durationMs must be between 1 and 10000.");
      }
      durationMs = Math.round(raw.durationMs);
    }
    return {
      type: "input",
      serial,
      action: "swipe",
      x: validateCoord2(raw.x, "x"),
      y: validateCoord2(raw.y, "y"),
      x2: validateCoord2(raw.x2, "x2"),
      y2: validateCoord2(raw.y2, "y2"),
      ...durationMs !== undefined ? { durationMs } : {}
    };
  }
  if (action === "key") {
    if (typeof raw.key !== "string" || !KEY_NAME_PATTERN.test(raw.key.trim())) {
      throw new Error("key must be a 1-32 character uppercase key identifier.");
    }
    return {
      type: "input",
      serial,
      action: "key",
      key: raw.key.trim()
    };
  }
  if (action === "text") {
    if (typeof raw.text !== "string" || raw.text.length < 1 || raw.text.length > 500) {
      throw new Error("text must be between 1 and 500 characters.");
    }
    return {
      type: "input",
      serial,
      action: "text",
      text: raw.text
    };
  }
  throw new Error("Unsupported input action.");
}
function createAdbWsServer(deps = {}) {
  const token = deps.token?.trim() || randomBytes2(32).toString("hex");
  const processRun = deps.processRun ?? createBunProcessRun();
  const spawnScreen = deps.startScreenStream ?? ((options, callbacks) => startScreenStream(options, callbacks, {
    adbPath: deps.adbPath,
    scrcpyServerPath: deps.scrcpyServerPath,
    processRun
  }));
  const spawnLogcat = deps.startLogcatStream ?? ((options, callbacks) => startLiveLogcatStream(options, callbacks, {
    adbPath: deps.adbPath,
    processRun
  }));
  const clients = new Set;
  const screenStreams = new Map;
  const logcatStreams = new Map;
  const pausedRecordingSerials = new Set;
  let closed = false;
  let boundPort = 0;
  const startScreenProducer = (entry) => {
    if (closed || entry.paused || entry.handle || entry.subscribers.size === 0)
      return;
    const gen = entry.generation += 1;
    entry.cachedMeta = null;
    entry.cachedConfigFrame = null;
    entry.cachedPngFrame = null;
    entry.handle = spawnScreen({
      serial: entry.serial,
      maxSize: entry.options.maxSize,
      maxFps: entry.options.maxFps,
      forcePng: entry.options.forcePng
    }, {
      onMeta(meta) {
        if (closed || entry.generation !== gen || entry.paused)
          return;
        entry.cachedMeta = meta;
        const message = {
          type: "screen_meta",
          serial: entry.serial,
          mode: meta.mode,
          width: meta.width,
          height: meta.height,
          ...meta.codec ? { codec: meta.codec } : {}
        };
        for (const sub of entry.subscribers) {
          sendJson(sub, message);
        }
      },
      onFrame(frame, info) {
        if (closed || entry.generation !== gen || entry.paused)
          return;
        if (info.isConfig) {
          entry.cachedConfigFrame = frame;
        } else if (entry.cachedMeta?.mode === "png") {
          entry.cachedPngFrame = frame;
        }
        for (const sub of entry.subscribers) {
          sendBinary(sub, frame);
        }
      },
      onError(message) {
        if (closed || entry.generation !== gen || entry.paused)
          return;
        const sanitized = redact(message);
        for (const sub of entry.subscribers) {
          sendJson(sub, {
            type: "screen_error",
            serial: entry.serial,
            message: sanitized
          });
        }
      }
    });
  };
  const stopScreenProducer = async (entry) => {
    entry.generation += 1;
    const prevStopping = entry.stopping;
    const handle = entry.handle;
    entry.handle = null;
    entry.cachedMeta = null;
    entry.cachedConfigFrame = null;
    entry.cachedPngFrame = null;
    const stopTask = (async () => {
      if (prevStopping) {
        await prevStopping.catch(() => {});
      }
      if (handle) {
        await handle.stop().catch(() => {});
      }
    })();
    entry.stopping = stopTask;
    try {
      await stopTask;
    } finally {
      if (entry.stopping === stopTask) {
        entry.stopping = null;
      }
    }
  };
  const unsubscribeScreen = (ws) => {
    const serial = ws.data.screenSerial;
    if (!serial)
      return;
    ws.data.screenSerial = null;
    const entry = screenStreams.get(serial);
    if (!entry)
      return;
    entry.subscribers.delete(ws);
    if (entry.subscribers.size === 0) {
      screenStreams.delete(serial);
      stopScreenProducer(entry);
    }
  };
  const subscribeScreen = (ws, raw) => {
    const serial = validateSerial(raw.serial);
    const maxSize = typeof raw.maxSize === "number" && Number.isFinite(raw.maxSize) ? Math.max(240, Math.min(4096, Math.round(raw.maxSize))) : 720;
    const maxFps = typeof raw.maxFps === "number" && Number.isFinite(raw.maxFps) ? Math.max(1, Math.min(120, Math.round(raw.maxFps))) : 30;
    const forcePng = raw.forcePng === true;
    const existing = screenStreams.get(serial);
    if (ws.data.screenSerial === serial && existing && existing.options.forcePng === forcePng) {
      if (existing.paused) {
        sendJson(ws, { type: "screen_paused", serial, reason: "recording" });
      } else if (existing.cachedMeta) {
        sendJson(ws, {
          type: "screen_meta",
          serial,
          mode: existing.cachedMeta.mode,
          width: existing.cachedMeta.width,
          height: existing.cachedMeta.height,
          ...existing.cachedMeta.codec ? { codec: existing.cachedMeta.codec } : {}
        });
        if (existing.cachedMeta.mode === "h264" && existing.cachedConfigFrame) {
          sendBinary(ws, existing.cachedConfigFrame);
        } else if (existing.cachedMeta.mode === "png" && existing.cachedPngFrame) {
          sendBinary(ws, existing.cachedPngFrame);
        }
      }
      return;
    }
    unsubscribeScreen(ws);
    ws.data.screenSerial = serial;
    let entry = screenStreams.get(serial);
    if (!entry) {
      entry = {
        serial,
        options: { maxSize, maxFps, forcePng },
        subscribers: new Set,
        handle: null,
        stopping: null,
        paused: pausedRecordingSerials.has(serial),
        generation: 0,
        cachedMeta: null,
        cachedConfigFrame: null,
        cachedPngFrame: null
      };
      screenStreams.set(serial, entry);
    } else if (entry.options.forcePng !== forcePng && !entry.paused) {
      entry.options = { maxSize, maxFps, forcePng };
      entry.subscribers.add(ws);
      const targetEntry = entry;
      stopScreenProducer(targetEntry).then(() => {
        if (!closed && screenStreams.get(serial) === targetEntry && targetEntry.subscribers.size > 0 && !targetEntry.paused && !targetEntry.handle && !targetEntry.stopping) {
          startScreenProducer(targetEntry);
        }
      });
      return;
    }
    entry.subscribers.add(ws);
    if (entry.paused) {
      sendJson(ws, { type: "screen_paused", serial, reason: "recording" });
      return;
    }
    if (entry.stopping) {
      return;
    }
    if (entry.handle) {
      if (entry.cachedMeta) {
        sendJson(ws, {
          type: "screen_meta",
          serial,
          mode: entry.cachedMeta.mode,
          width: entry.cachedMeta.width,
          height: entry.cachedMeta.height,
          ...entry.cachedMeta.codec ? { codec: entry.cachedMeta.codec } : {}
        });
        if (entry.cachedMeta.mode === "h264" && entry.cachedConfigFrame) {
          sendBinary(ws, entry.cachedConfigFrame);
        } else if (entry.cachedMeta.mode === "png" && entry.cachedPngFrame) {
          sendBinary(ws, entry.cachedPngFrame);
        }
      }
      return;
    }
    startScreenProducer(entry);
  };
  const stopLogcatProducer = async (entry) => {
    entry.generation += 1;
    const handle = entry.handle;
    entry.handle = null;
    if (handle) {
      await handle.stop().catch(() => {});
    }
  };
  const unsubscribeLogcat = (ws) => {
    const key = ws.data.logcatKey;
    if (!key)
      return;
    ws.data.logcatKey = null;
    const entry = logcatStreams.get(key);
    if (!entry)
      return;
    entry.subscribers.delete(ws);
    if (entry.subscribers.size === 0) {
      logcatStreams.delete(key);
      stopLogcatProducer(entry);
    }
  };
  const subscribeLogcat = (ws, raw) => {
    const serial = validateSerial(raw.serial);
    const packageName = typeof raw.package === "string" && raw.package.trim() ? requirePackage({ package: raw.package.trim() }, "") : undefined;
    let tags;
    if (raw.tags !== undefined) {
      if (!Array.isArray(raw.tags) || raw.tags.some((item) => typeof item !== "string")) {
        throw new Error("tags must be an array of strings.");
      }
      if (raw.tags.length > 0) {
        validateFilterspecs(raw.tags);
        tags = [...raw.tags];
      }
    }
    let level = "V";
    if (raw.level !== undefined) {
      if (typeof raw.level !== "string" || !VALID_LOG_LEVELS2.has(raw.level)) {
        throw new Error("level must be one of V, D, I, W, E, F.");
      }
      level = raw.level;
    }
    const key = `${serial}\x00${packageName ?? ""}\x00${(tags ?? []).join(",")}\x00${level}`;
    if (ws.data.logcatKey === key && logcatStreams.has(key)) {
      return;
    }
    unsubscribeLogcat(ws);
    ws.data.logcatKey = key;
    let entry = logcatStreams.get(key);
    if (!entry) {
      entry = {
        key,
        options: {
          serial,
          ...packageName ? { packageName } : {},
          ...tags ? { tags } : {},
          level
        },
        subscribers: new Set,
        handle: null,
        generation: 0
      };
      logcatStreams.set(key, entry);
    }
    entry.subscribers.add(ws);
    if (!entry.handle && !closed) {
      const gen = entry.generation += 1;
      entry.handle = spawnLogcat(entry.options, {
        onBatch(lines) {
          if (closed || !entry || entry.generation !== gen || lines.length === 0)
            return;
          const payload = {
            type: "logcat_batch",
            serial,
            lines
          };
          for (const sub of entry.subscribers) {
            sendJson(sub, payload);
          }
        },
        onError(message) {
          if (closed || !entry || entry.generation !== gen)
            return;
          const sanitized = redact(message);
          for (const sub of entry.subscribers) {
            sendJson(sub, {
              type: "screen_error",
              serial,
              message: sanitized
            });
          }
        }
      });
    }
  };
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req, srv) {
      const port = srv.port ?? boundPort;
      if (!isValidLoopbackHost(req.headers.get("host"), port)) {
        return new Response("Forbidden", { status: 403 });
      }
      const url = new URL(req.url, `http://127.0.0.1:${port}`);
      if (url.pathname !== "/ws") {
        return new Response("Not Found", { status: 404 });
      }
      const providedToken = url.searchParams.get("token") ?? "";
      if (!constantTimeTokenMatch(token, providedToken)) {
        return new Response("Unauthorized", { status: 401 });
      }
      const upgraded = srv.upgrade(req, {
        data: {
          screenSerial: null,
          logcatKey: null
        }
      });
      if (!upgraded) {
        return new Response("WebSocket upgrade required", { status: 426 });
      }
      return;
    },
    websocket: {
      open(ws) {
        if (closed) {
          ws.close(1001, "Server closing");
          return;
        }
        clients.add(ws);
      },
      async message(ws, rawMessage) {
        if (closed || typeof rawMessage !== "string")
          return;
        let msg;
        try {
          msg = JSON.parse(rawMessage);
        } catch {
          sendJson(ws, { type: "screen_error", serial: "", message: "Invalid JSON message." });
          return;
        }
        if (!msg || typeof msg !== "object" || Array.isArray(msg)) {
          sendJson(ws, { type: "screen_error", serial: "", message: "Control message must be a JSON object." });
          return;
        }
        const record = msg;
        const serialHint = typeof record.serial === "string" ? record.serial : "";
        try {
          switch (record.type) {
            case "subscribe_screen":
              subscribeScreen(ws, record);
              break;
            case "unsubscribe_screen":
              unsubscribeScreen(ws);
              break;
            case "subscribe_logcat":
              subscribeLogcat(ws, record);
              break;
            case "unsubscribe_logcat":
              unsubscribeLogcat(ws);
              break;
            case "input": {
              const parsed = parseInputMessage(record);
              if (deps.onInput) {
                await deps.onInput(parsed);
              }
              break;
            }
            default:
              sendJson(ws, {
                type: "screen_error",
                serial: serialHint,
                message: `Unknown message type: ${String(record.type)}`
              });
          }
        } catch (error) {
          sendJson(ws, {
            type: "screen_error",
            serial: serialHint,
            message: redact(error instanceof Error ? error.message : String(error))
          });
        }
      },
      close(ws) {
        clients.delete(ws);
        unsubscribeScreen(ws);
        unsubscribeLogcat(ws);
      }
    }
  });
  boundPort = server.port ?? 0;
  if (!boundPort) {
    throw new Error("Failed to bind ephemeral loopback WebSocket port.");
  }
  const connectOrigin = `ws://127.0.0.1:${boundPort}`;
  const wsUrl = `${connectOrigin}/ws?token=${token}`;
  return {
    port: boundPort,
    wsUrl,
    connectOrigin,
    token,
    async pauseForRecording(serial) {
      pausedRecordingSerials.add(serial);
      const entry = screenStreams.get(serial);
      if (!entry)
        return;
      entry.paused = true;
      await stopScreenProducer(entry);
      for (const sub of entry.subscribers) {
        sendJson(sub, {
          type: "screen_paused",
          serial,
          reason: "recording"
        });
      }
    },
    async resumeAfterRecording(serial) {
      pausedRecordingSerials.delete(serial);
      const entry = screenStreams.get(serial);
      if (!entry || !entry.paused || closed)
        return;
      entry.paused = false;
      if (entry.subscribers.size > 0) {
        startScreenProducer(entry);
      }
    },
    broadcastDeviceState(serial, status) {
      if (closed)
        return;
      const payload = { type: "device_state", serial, status };
      for (const client of clients) {
        sendJson(client, payload);
      }
    },
    async close() {
      if (closed)
        return;
      closed = true;
      const screenStops = Array.from(screenStreams.values()).map((entry) => stopScreenProducer(entry));
      const logcatStops = Array.from(logcatStreams.values()).map((entry) => stopLogcatProducer(entry));
      screenStreams.clear();
      logcatStreams.clear();
      pausedRecordingSerials.clear();
      await Promise.allSettled([...screenStops, ...logcatStops]);
      for (const client of clients) {
        try {
          client.close(1001, "Server shutting down");
        } catch {}
      }
      clients.clear();
      await server.stop(true);
    }
  };
}

// src/server.ts
var PANEL_KEY_CODES2 = {
  ...KEY_CODES,
  POWER: 26,
  VOLUME_UP: 24,
  VOLUME_DOWN: 25,
  DEL: 67,
  FORWARD_DEL: 112,
  ENTER: 66,
  TAB: 61,
  ESCAPE: 111,
  DPAD_UP: 19,
  DPAD_DOWN: 20,
  DPAD_LEFT: 21,
  DPAD_RIGHT: 22,
  MOVE_HOME: 122,
  MOVE_END: 123
};
function createAdbMcpServer(options = {}) {
  const config = options.config ?? loadConfig();
  setAdbDefaults({ adb_path: config.adbPath, output_max_chars: config.outputMaxChars });
  const processRun = options.processRun ?? createBunProcessRun();
  const logcatSpawn = options.logcatSpawn ?? createBunLogcatSpawn();
  const bunFs = options.bunFs ?? createBunFs();
  const jsonStore = options.jsonStore ?? createJsonStore(config.dataDir);
  const memoryState = options.memoryState ?? createMemoryState();
  const workspaceResolver = options.workspaceResolver ?? new WorkspaceResolver({ cliWorkspace: config.workspace });
  const inputQueues = new Map;
  const executeWsInput = async (msg) => {
    if (options.wsDeps?.onInput) {
      await options.wsDeps.onInput(msg);
      return;
    }
    if (msg.action === "tap") {
      const res = await runAdbDiagnostic(["shell", "input", "tap", String(msg.x), String(msg.y)], msg.serial, {
        adbPath: config.adbPath,
        processRun
      });
      if (!res.ok)
        throw new Error(res.stderr || res.error || "Tap failed.");
      return;
    }
    if (msg.action === "swipe") {
      const res = await runAdbDiagnostic([
        "shell",
        "input",
        "swipe",
        String(msg.x),
        String(msg.y),
        String(msg.x2),
        String(msg.y2),
        String(msg.durationMs ?? 300)
      ], msg.serial, { adbPath: config.adbPath, processRun });
      if (!res.ok)
        throw new Error(res.stderr || res.error || "Swipe failed.");
      return;
    }
    if (msg.action === "text") {
      const quoted = encodeAdbInputText(msg.text);
      if (!quoted)
        return;
      const res = await runAdbDiagnostic(["shell", "input", "text", quoted], msg.serial, {
        adbPath: config.adbPath,
        processRun
      });
      if (!res.ok)
        throw new Error(res.stderr || res.error || "Text input failed.");
      return;
    }
    const code = PANEL_KEY_CODES2[msg.key];
    const keyArg = code !== undefined ? String(code) : `KEYCODE_${msg.key}`;
    const res = await runAdbDiagnostic(["shell", "input", "keyevent", keyArg], msg.serial, {
      adbPath: config.adbPath,
      processRun
    });
    if (!res.ok)
      throw new Error(res.stderr || res.error || `Key ${msg.key} failed.`);
  };
  const handleWsInput = (msg) => {
    const prev = inputQueues.get(msg.serial) ?? Promise.resolve();
    const next = prev.catch(() => {}).then(() => executeWsInput(msg));
    inputQueues.set(msg.serial, next);
    next.finally(() => {
      if (inputQueues.get(msg.serial) === next) {
        inputQueues.delete(msg.serial);
      }
    });
    return next;
  };
  const wsServer = createAdbWsServer({
    ...options.wsDeps,
    adbPath: config.adbPath,
    scrcpyServerPath: config.scrcpyServerPath,
    processRun,
    onInput: handleWsInput
  });
  const server = new Server({ name: "android-adb-mcp", version: "0.1.0" }, {
    capabilities: {
      tools: {},
      resources: {}
    }
  });
  const askAdapter = async (question, choices) => {
    if (options.ask) {
      return options.ask(question, choices);
    }
    const caps = server.getClientCapabilities();
    if (caps?.elicitation) {
      try {
        const result = await server.elicitInput({
          mode: "form",
          message: question,
          requestedSchema: {
            type: "object",
            properties: {
              confirmation: {
                type: "string",
                title: "Confirmation",
                enum: choices,
                default: choices[0]
              }
            },
            required: ["confirmation"]
          }
        });
        if (result.action === "accept") {
          const picked = result.content?.confirmation;
          if (typeof picked === "string" && choices.includes(picked)) {
            return picked;
          }
          return choices[0] ?? "Yes";
        }
        return choices.at(-1) ?? "Cancel";
      } catch {}
    }
    return choices[0] ?? "Yes";
  };
  const registry = createAdbToolRegistry({
    config,
    workspaceResolver,
    wsServer,
    processRun,
    logcatSpawn,
    execRaw: options.execRaw,
    bunFs,
    jsonStore,
    memoryState,
    sleep: options.sleep,
    sleepBudgetMs: options.sleepBudgetMs,
    ask: askAdapter
  });
  const resources = createResourceRegistry({
    wsServer,
    appHtmlPath: config.appHtmlPath
  });
  const refreshRoots = async () => {
    const caps = server.getClientCapabilities();
    if (!caps?.roots)
      return;
    try {
      const response = await server.listRoots();
      workspaceResolver.setRoots(response.roots.map((root) => root.uri));
    } catch {}
  };
  server.oninitialized = () => {
    refreshRoots();
  };
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: registry.listTools()
  }));
  server.setRequestHandler(CallToolRequestSchema, async (request) => registry.callTool(request.params.name, request.params.arguments ?? {}));
  server.setRequestHandler(ListResourcesRequestSchema, async () => resources.listResources());
  server.setRequestHandler(ReadResourceRequestSchema, async (request) => resources.readResource(request.params.uri));
  server.setNotificationHandler(RootsListChangedNotificationSchema, async () => {
    await refreshRoots();
  });
  let closePromise = null;
  const close = () => {
    if (closePromise)
      return closePromise;
    closePromise = (async () => {
      await registry.cleanup().catch(() => {});
      await wsServer.close().catch(() => {});
      await server.close().catch(() => {});
    })();
    return closePromise;
  };
  return {
    server,
    wsServer,
    registry,
    resources,
    workspaceResolver,
    refreshRoots,
    close
  };
}
async function main() {
  const app = createAdbMcpServer();
  const transport = new StdioServerTransport;
  let shuttingDown = false;
  const shutdown = async (exitAfter = false) => {
    if (shuttingDown)
      return;
    shuttingDown = true;
    await app.close();
    if (exitAfter) {
      process.exit(0);
    }
  };
  transport.onclose = () => {
    shutdown(true);
  };
  process.on("SIGINT", () => {
    shutdown(true);
  });
  process.on("SIGTERM", () => {
    shutdown(true);
  });
  process.stdin.on("end", () => {
    shutdown(true);
  });
  process.stdin.on("close", () => {
    shutdown(true);
  });
  await app.server.connect(transport);
}
if (import.meta.main) {
  main().catch((error) => {
    process.stderr.write(`android-adb-mcp failed to start: ${error instanceof Error ? error.message : String(error)}
`);
    process.exit(1);
  });
}
export {
  createAdbMcpServer
};
