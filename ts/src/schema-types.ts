// Structurally identical to `@shing.wong/sure-factor@0.7.0`'s introspection
// types and to `sure-store`'s index kinds. Defined locally so this package
// stays dependency-free; a type-level test pins the shared shape.

export type IndexKind = "btree" | "partial" | "expression" | "fts";

export interface ColumnInfo {
  columnName: string;
  dataType: string;
  isNullable: boolean;
  maxLength: number | null;
  defaultValue: string | null;
  isPrimaryKey: boolean;
  foreignKey: { table: string; column: string } | null;
  comment?: string | null;
  group?: string | null;
  enumValues?: string[] | null;
}

export interface TableInfo {
  tableName: string;
  schema: string;
  columns: ColumnInfo[];
}

export interface IndexInfo {
  name: string;
  table: string;
  columns: string[];
  unique?: boolean;
  kind?: IndexKind;
}

export interface SchemaInfo {
  tables: TableInfo[];
  indexes?: IndexInfo[];
}
