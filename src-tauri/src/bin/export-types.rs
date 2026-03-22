//! Generate TypeScript types from Rust types
//!
//! Run with: TS_RS_EXPORT_DIR=../src/api/generated cargo run --bin export-types

fn main() {
    // Just referencing the types is enough for ts-rs to export them
    // The actual export happens during build when TS_RS_EXPORT_DIR is set
    println!("TypeScript types are exported during build when TS_RS_EXPORT_DIR is set.");
    println!("Run: TS_RS_EXPORT_DIR=../src/api/generated cargo build");
}
