import type { QueryResultRow } from 'pg';

/**
 * Cliente de consultas sobre Postgres puro, com a mesma API encadeada e o mesmo formato de
 * resposta (`{ data, error, count }`) que os repositórios já usavam com o PostgREST.
 * As linhas saem do banco como JSON, então datas, números e JSONB chegam com os mesmos tipos.
 */
export interface SqlExecutor {
  query(text: string, values?: unknown[]): Promise<{ rows: QueryResultRow[]; rowCount?: number | null }>;
}

export interface DbError {
  code: string;
  message: string;
  details: string | null;
  hint: string | null;
}

// Os repositórios validam/mapeiam as linhas; o cliente não conhece o schema.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Untyped = any;

export type DbResult<T = Untyped> =
  | { data: T; error: null; count: number | null }
  | { data: null; error: DbError; count: null };

interface SelectOptions {
  count?: 'exact';
  head?: boolean;
}

interface UpsertOptions {
  onConflict?: string;
  ignoreDuplicates?: boolean;
}

type Row = Record<string, unknown>;
type Cardinality = 'many' | 'single' | 'maybeSingle';

/** Relações embutidas usadas nos selects: tabela → coluna de referência na tabela consultada. */
const EMBED_FOREIGN_KEYS: Record<string, string> = { foods: 'food_id', profiles: 'user_id' };

const COMPARISONS: Record<string, string> = {
  eq: '=',
  neq: '<>',
  gt: '>',
  gte: '>=',
  lt: '<',
  lte: '<=',
};

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/i;

function ident(name: string): string {
  const trimmed = name.trim();
  if (!IDENTIFIER.test(trimmed)) throw new Error(`Identificador SQL inválido: ${name}`);
  return `"${trimmed}"`;
}

/** Coluna simples ou caminho JSON (`payload->>from_id`, `gamificacao->nivel_xp`). */
function columnExpression(path: string): string {
  const [column, ...rest] = path.split(/(->>|->)/);
  let sql = `t.${ident(column)}`;
  for (let i = 0; i < rest.length; i += 2) {
    const key = rest[i + 1];
    if (!key || !IDENTIFIER.test(key)) throw new Error(`Caminho JSON inválido: ${path}`);
    sql += `${rest[i]}'${key}'`;
  }
  return sql;
}

function splitTopLevel(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of input) {
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (char === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter(Boolean);
}

function projection(columns: string): string {
  return splitTopLevel(columns)
    .map((part) => {
      if (part === '*') return 't.*';
      const embed = /^([a-z_]+)\((.+)\)$/is.exec(part);
      if (!embed) return `t.${ident(part)}`;
      const [, table, inner] = embed;
      const foreignKey = EMBED_FOREIGN_KEYS[table];
      if (!foreignKey) throw new Error(`Relação não mapeada no select: ${table}`);
      const innerColumns = splitTopLevel(inner)
        .map((column) => (column === '*' ? 'e.*' : `e.${ident(column)}`))
        .join(', ');
      return `(select row_to_json(j) from (select ${innerColumns} from public.${ident(table)} e where e.id = t.${ident(foreignKey)}) j) as ${ident(table)}`;
    })
    .join(', ');
}

/** O tipo final vem da coluna comparada; por isso os valores seguem como texto. */
function toParam(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object' && value !== null) return JSON.stringify(value);
  return String(value);
}

export function toDbError(error: unknown): DbError {
  const source = (typeof error === 'object' && error !== null ? error : {}) as {
    code?: unknown;
    message?: unknown;
    detail?: unknown;
    hint?: unknown;
  };
  return {
    code: typeof source.code === 'string' ? source.code : '',
    message: typeof source.message === 'string' ? source.message : String(error),
    details: typeof source.detail === 'string' ? source.detail : null,
    hint: typeof source.hint === 'string' ? source.hint : null,
  };
}

function applyCardinality(rows: unknown[], cardinality: Cardinality): DbResult {
  if (cardinality === 'many') return { data: rows, error: null, count: null };
  if (rows.length === 1) return { data: rows[0], error: null, count: null };
  if (rows.length === 0 && cardinality === 'maybeSingle') return { data: null, error: null, count: null };
  return {
    data: null,
    error: {
      code: 'PGRST116',
      message: 'Cannot coerce the result to a single JSON object',
      details: `The result contains ${rows.length} rows`,
      hint: null,
    },
    count: null,
  };
}

abstract class Thenable<T> implements PromiseLike<DbResult<T>> {
  protected cardinality: Cardinality = 'many';

  protected abstract run(): Promise<DbResult>;

  single(): PromiseLike<DbResult> {
    this.cardinality = 'single';
    return this;
  }

  maybeSingle(): PromiseLike<DbResult> {
    this.cardinality = 'maybeSingle';
    return this;
  }

  then<A = DbResult<T>, B = never>(
    onFulfilled?: ((value: DbResult<T>) => A | PromiseLike<A>) | null,
    onRejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return this.run()
      .catch((error: unknown): DbResult => ({ data: null, error: toDbError(error), count: null }))
      .then(onFulfilled, onRejected);
  }
}

type Action =
  | { kind: 'select' }
  | { kind: 'insert'; rows: Row[]; upsert: UpsertOptions | null }
  | { kind: 'update'; patch: Row }
  | { kind: 'delete' };

export class TableQuery extends Thenable<Untyped[]> {
  private action: Action = { kind: 'select' };
  private columns: string | null = null;
  private options: SelectOptions = {};
  private readonly params: unknown[] = [];
  private readonly conditions: string[] = [];
  private readonly ordering: string[] = [];
  private limitCount: number | null = null;
  private offsetCount = 0;

  constructor(
    private readonly executor: SqlExecutor,
    private readonly table: string,
  ) {
    super();
  }

  select(columns = '*', options: SelectOptions = {}): this {
    this.columns = columns;
    this.options = options;
    return this;
  }

  insert(rows: object | object[]): this {
    this.action = { kind: 'insert', rows: this.normalizeRows(rows), upsert: null };
    return this;
  }

  upsert(rows: object | object[], options: UpsertOptions = {}): this {
    this.action = { kind: 'insert', rows: this.normalizeRows(rows), upsert: options };
    return this;
  }

  update(patch: object): this {
    this.action = { kind: 'update', patch: this.normalizeRows(patch)[0] };
    return this;
  }

  delete(): this {
    this.action = { kind: 'delete' };
    return this;
  }

  eq(column: string, value: unknown): this {
    return this.where(column, 'eq', value);
  }

  neq(column: string, value: unknown): this {
    return this.where(column, 'neq', value);
  }

  gt(column: string, value: unknown): this {
    return this.where(column, 'gt', value);
  }

  gte(column: string, value: unknown): this {
    return this.where(column, 'gte', value);
  }

  lt(column: string, value: unknown): this {
    return this.where(column, 'lt', value);
  }

  lte(column: string, value: unknown): this {
    return this.where(column, 'lte', value);
  }

  ilike(column: string, pattern: string): this {
    return this.where(column, 'ilike', pattern);
  }

  is(column: string, value: boolean | null): this {
    return this.where(column, 'is', value);
  }

  not(column: string, operator: string, value: unknown): this {
    this.conditions.push(`not (${this.condition(column, operator, value)})`);
    return this;
  }

  in(column: string, values: readonly unknown[]): this {
    this.conditions.push(`${columnExpression(column)} = any(${this.param(values.map(toParam))})`);
    return this;
  }

  contains(column: string, values: readonly unknown[]): this {
    this.conditions.push(`${columnExpression(column)} @> ${this.param(values.map(toParam))}`);
    return this;
  }

  /** `coluna.operador.valor,coluna.operador.valor` — o valor pode conter pontos. */
  or(filters: string): this {
    const parts = splitTopLevel(filters).map((filter) => {
      const match = /^([^.]+)\.([a-z]+)\.(.*)$/s.exec(filter);
      if (!match) throw new Error(`Filtro or() inválido: ${filter}`);
      return this.condition(match[1], match[2], match[3]);
    });
    this.conditions.push(`(${parts.join(' or ')})`);
    return this;
  }

  order(column: string, options: { ascending?: boolean; nullsFirst?: boolean } = {}): this {
    const direction = options.ascending === false ? 'desc' : 'asc';
    const nulls = options.nullsFirst === undefined ? '' : options.nullsFirst ? ' nulls first' : ' nulls last';
    this.ordering.push(`${columnExpression(column)} ${direction}${nulls}`);
    return this;
  }

  limit(count: number): this {
    this.limitCount = Math.max(0, Math.trunc(count));
    return this;
  }

  range(from: number, to: number): this {
    this.offsetCount = Math.max(0, Math.trunc(from));
    return this.limit(to - from + 1);
  }

  private normalizeRows(rows: object | object[]): Row[] {
    // O ciclo JSON descarta `undefined` e serializa Date, como o cliente HTTP fazia.
    return JSON.parse(JSON.stringify(Array.isArray(rows) ? rows : [rows])) as Row[];
  }

  private param(value: unknown): string {
    this.params.push(value);
    return `$${this.params.length}`;
  }

  private where(column: string, operator: string, value: unknown): this {
    this.conditions.push(this.condition(column, operator, value));
    return this;
  }

  private condition(column: string, operator: string, value: unknown): string {
    const expression = columnExpression(column);
    if (operator === 'is') {
      if (value === null || value === 'null') return `${expression} is null`;
      if (value === true || value === 'true') return `${expression} is true`;
      if (value === false || value === 'false') return `${expression} is false`;
      throw new Error(`Valor inválido para is: ${String(value)}`);
    }
    if (operator === 'ilike') return `${expression} ilike ${this.param(toParam(value).replaceAll('*', '%'))}`;
    const comparison = COMPARISONS[operator];
    if (!comparison) throw new Error(`Operador não suportado: ${operator}`);
    return `${expression} ${comparison} ${this.param(toParam(value))}`;
  }

  private whereClause(): string {
    return this.conditions.length ? ` where ${this.conditions.join(' and ')}` : '';
  }

  private async primaryKey(): Promise<string> {
    const { rows } = await this.executor.query(
      `select a.attname as name from pg_index i
       join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
       where i.indisprimary and i.indrelid = to_regclass($1)`,
      [`public.${ident(this.table)}`],
    );
    return rows.map((row) => String(row.name)).join(',');
  }

  protected async run(): Promise<DbResult> {
    const target = `public.${ident(this.table)}`;

    if (this.action.kind === 'select') {
      const filters = this.whereClause();
      let count: number | null = null;
      if (this.options.count) {
        const { rows } = await this.executor.query(`select count(*)::int as total from ${target} t${filters}`, this.params);
        count = Number(rows[0].total);
        if (this.options.head) return { data: null, error: null, count };
      }
      const order = this.ordering.length ? ` order by ${this.ordering.join(', ')}` : '';
      const limit = this.limitCount === null ? '' : ` limit ${this.limitCount}`;
      const offset = this.offsetCount ? ` offset ${this.offsetCount}` : '';
      const { rows } = await this.executor.query(
        `select row_to_json(r) as row from (select ${projection(this.columns ?? '*')} from ${target} t${filters}${order}${limit}${offset}) r`,
        this.params,
      );
      const result = applyCardinality(rows.map((row) => row.row), this.cardinality);
      return result.error ? result : { ...result, count };
    }

    const mutation = await this.mutationSql(target);
    if (!mutation) return this.columns === null ? { data: null, error: null, count: null } : applyCardinality([], this.cardinality);
    if (this.columns === null) {
      await this.executor.query(mutation, this.params);
      return { data: null, error: null, count: null };
    }
    const { rows } = await this.executor.query(
      `with t as (${mutation} returning t.*) select row_to_json(r) as row from (select ${projection(this.columns)} from t) r`,
      this.params,
    );
    return applyCardinality(rows.map((row) => row.row), this.cardinality);
  }

  private async mutationSql(target: string): Promise<string | null> {
    if (this.action.kind === 'delete') return `delete from ${target} t${this.whereClause()}`;

    if (this.action.kind === 'update') {
      const columns = Object.keys(this.action.patch).map(ident);
      if (columns.length === 0) return null;
      const payload = this.param(JSON.stringify(this.action.patch));
      const assignments = columns.map((column) => `${column} = p.${column}`).join(', ');
      return `update ${target} t set ${assignments} from json_populate_record(null::${target}, ${payload}::json) p${this.whereClause()}`;
    }

    if (this.action.kind !== 'insert' || this.action.rows.length === 0) return null;
    const { rows, upsert } = this.action;
    const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))].map(ident);
    const payload = this.param(JSON.stringify(rows));
    const list = columns.join(', ');
    let sql = columns.length
      ? `insert into ${target} as t (${list}) select ${list} from json_populate_recordset(null::${target}, ${payload}::json)`
      : null;
    if (sql && upsert) {
      const conflict = (upsert.onConflict ?? (await this.primaryKey())).split(',').map(ident);
      const updates = columns.map((column) => `${column} = excluded.${column}`).join(', ');
      sql += ` on conflict (${conflict.join(', ')}) do ${upsert.ignoreDuplicates ? 'nothing' : `update set ${updates}`}`;
    }
    return sql;
  }
}

interface FunctionSignature {
  argNames: string[];
  argTypes: string[];
  required: number;
  returnsSet: boolean;
  returnsVoid: boolean;
}

const signatureCache = new WeakMap<SqlExecutor, Map<string, FunctionSignature[]>>();

async function loadSignatures(executor: SqlExecutor, name: string): Promise<FunctionSignature[]> {
  let cache = signatureCache.get(executor);
  if (!cache) {
    cache = new Map();
    signatureCache.set(executor, cache);
  }
  const cached = cache.get(name);
  if (cached) return cached;
  const { rows } = await executor.query(
    `select to_json(coalesce(p.proargnames, '{}')) as names,
            (select coalesce(json_agg(format_type(a.type, null) order by a.position), '[]'::json)
               from unnest(p.proargtypes::oid[]) with ordinality a(type, position)) as types,
            p.pronargs - p.pronargdefaults as required,
            p.proretset as returns_set,
            p.prorettype = 'void'::regtype as returns_void
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = $1`,
    [name],
  );
  const signatures = rows.map((row) => ({
    argNames: (row.names as string[]).slice(0, (row.types as string[]).length),
    argTypes: row.types as string[],
    required: Number(row.required),
    returnsSet: Boolean(row.returns_set),
    returnsVoid: Boolean(row.returns_void),
  }));
  if (signatures.length > 0) cache.set(name, signatures);
  return signatures;
}

export class FunctionCall extends Thenable<Untyped> {
  constructor(
    private readonly executor: SqlExecutor,
    private readonly name: string,
    private readonly args: object,
  ) {
    super();
  }

  protected async run(): Promise<DbResult> {
    const args = JSON.parse(JSON.stringify(this.args)) as Row;
    const names = Object.keys(args);
    const signature = (await loadSignatures(this.executor, this.name)).find(
      (candidate) =>
        names.every((name) => candidate.argNames.includes(name)) &&
        candidate.argNames.slice(0, candidate.required).every((name) => names.includes(name)),
    );
    if (!signature) {
      return {
        data: null,
        error: {
          code: 'PGRST202',
          message: `Could not find the function public.${this.name}(${names.join(', ')}) in the schema cache`,
          details: null,
          hint: null,
        },
        count: null,
      };
    }

    const values: unknown[] = [];
    let call = `public.${ident(this.name)}(`;
    let source = '';
    if (names.length > 0) {
      const columns = names.map((name) => `${ident(name)} ${signature.argTypes[signature.argNames.indexOf(name)]}`);
      values.push(JSON.stringify(args));
      source = `json_to_record($1::json) as a(${columns.join(', ')})`;
      call += names.map((name) => `${ident(name)} := a.${ident(name)}`).join(', ');
    }
    call += ')';

    if (signature.returnsVoid) {
      await this.executor.query(`select ${call}${source ? ` from ${source}` : ''}`, values);
      return { data: null, error: null, count: null };
    }
    if (signature.returnsSet) {
      const { rows } = await this.executor.query(
        `select to_json(f) as row from ${source ? `${source}, lateral ` : ''}${call} f`,
        values,
      );
      return applyCardinality(rows.map((row) => row.row), this.cardinality);
    }
    const { rows } = await this.executor.query(`select to_json(${call}) as row${source ? ` from ${source}` : ''}`, values);
    return { data: rows[0]?.row ?? null, error: null, count: null };
  }
}

export interface DbClient {
  from(table: string): TableQuery;
  rpc(name: string, args?: object): FunctionCall;
}

export function createDbClient(executor: SqlExecutor): DbClient {
  return {
    from: (table) => new TableQuery(executor, table),
    rpc: (name, args = {}) => new FunctionCall(executor, name, args),
  };
}
