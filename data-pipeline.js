// ═══════════════════════════════════════════════════════════
// DATA: Pipeline Stages & Target LLVM IR
// ═══════════════════════════════════════════════════════════
const STAGES = [
  {
    id: 0, label: "Preprocessor", cmd: "gcc -E",
    desc: "Expands macros, processes #include and #define directives, strips comments, and emits line markers. The compiler proper never sees preprocessor directives.",
    inputLabel: "Source (.c)", outputLabel: "Preprocessed (.i)",
    input: `<span class="kw">#include</span> <span class="st">&lt;stdio.h&gt;</span>
<span class="kw">#define</span> <span class="fn">SQUARE</span>(x)  ((x)*(x))

<span class="kw">int</span> <span class="fn">add</span>(<span class="kw">int</span> a, <span class="kw">int</span> b) { <span class="kw">return</span> a + b; }
<span class="kw">int</span> <span class="fn">main</span>() {
    <span class="kw">int</span> x = <span class="fn">add</span>(<span class="nm">3</span>, <span class="nm">4</span>);
    <span class="kw">return</span> x;
}`,
    output: `<span class="cm"># 1 "test.c"</span>
<span class="cm"># 1 "&lt;built-in&gt;"</span>
<span class="cm"># 1 "&lt;command-line&gt;"</span>
<span class="cm"># 31 "&lt;command-line&gt;"</span>
<span class="cm"># 1 "/usr/include/stdc-predef.h" 1 3 4</span>
<span class="cm"># 32 "&lt;command-line&gt;" 2</span>
<span class="cm"># 1 "test.c"</span>
<span class="cm"># 1 "/usr/include/stdio.h" 1 3 4</span>
<span class="cm"># ... (2000+ lines from stdio.h) ...</span>
<span class="cm"># 875 "/usr/include/stdio.h" 3 4</span>
<span class="kw">extern</span> <span class="kw">int</span> <span class="fn">printf</span> (<span class="kw">const</span> <span class="kw">char</span> *<span class="kw">__restrict</span> <span class="fn">__format</span>, ...);
<span class="cm"># 3 "test.c"</span>

<span class="kw">int</span> <span class="fn">add</span>(<span class="kw">int</span> a, <span class="kw">int</span> b) { <span class="kw">return</span> a + b; }
<span class="kw">int</span> <span class="fn">main</span>() {
    <span class="kw">int</span> x = <span class="fn">add</span>(<span class="nm">3</span>, <span class="nm">4</span>);
    <span class="kw">return</span> x;
}`,
    changes: ["#include replaced with full contents of stdio.h (~2000 lines)", "#define SQUARE(x) macro recorded — would be expanded at use sites", "All comments stripped from source", "Line marker directives (#) inserted for error reporting"],
    concept: "<strong>Key insight:</strong> The preprocessor is a pure text transformer — it knows nothing about C syntax. It can produce output that is not valid C. The compiler only ever compiles the <em>preprocessed</em> form."
  },
  {
    id: 1, label: "Lexer", cmd: "clang -fsyntax-only (lex phase)",
    desc: "Breaks the character stream into a flat sequence of tokens. Each token has a type and value. Whitespace and comments are discarded. This is the last phase that deals with raw text.",
    inputLabel: "Preprocessed text", outputLabel: "Token stream",
    input: `<span class="cm">/* simplified — our two functions */</span>
<span class="kw">int</span> <span class="fn">add</span>(<span class="kw">int</span> a, <span class="kw">int</span> b) { <span class="kw">return</span> a + b; }
<span class="kw">int</span> <span class="fn">main</span>() { <span class="kw">int</span> x = <span class="fn">add</span>(<span class="nm">3</span>, <span class="nm">4</span>); <span class="kw">return</span> x; }`,
    output: `<span class="ty">TOKEN</span>          <span class="fn">TYPE</span>              <span class="nm">LINE  COL</span>
<span class="kw">int</span>            <span class="ty">kw_int</span>            <span class="nm">1     1</span>
<span class="fn">add</span>            <span class="ty">identifier</span>        <span class="nm">1     5</span>
<span class="op">(</span>              <span class="ty">l_paren</span>           <span class="nm">1     8</span>
<span class="kw">int</span>            <span class="ty">kw_int</span>            <span class="nm">1     9</span>
<span class="fn">a</span>              <span class="ty">identifier</span>        <span class="nm">1     13</span>
<span class="op">,</span>              <span class="ty">comma</span>             <span class="nm">1     14</span>
<span class="kw">int</span>            <span class="ty">kw_int</span>            <span class="nm">1     16</span>
<span class="fn">b</span>              <span class="ty">identifier</span>        <span class="nm">1     20</span>
<span class="op">)</span>              <span class="ty">r_paren</span>           <span class="nm">1     21</span>
<span class="op">{</span>              <span class="ty">l_brace</span>           <span class="nm">1     23</span>
<span class="kw">return</span>         <span class="ty">kw_return</span>         <span class="nm">1     25</span>
<span class="fn">a</span>              <span class="ty">identifier</span>        <span class="nm">1     32</span>
<span class="op">+</span>              <span class="ty">plus</span>              <span class="nm">1     34</span>
<span class="fn">b</span>              <span class="ty">identifier</span>        <span class="nm">1     36</span>
<span class="op">;</span>              <span class="ty">semi</span>              <span class="nm">1     37</span>
<span class="op">}</span>              <span class="ty">r_brace</span>           <span class="nm">1     39</span>
<span class="cm">... (main function tokens follow)</span>
<span class="nm">3</span>              <span class="ty">numeric_constant</span>  <span class="nm">2     22</span>
<span class="nm">4</span>              <span class="ty">numeric_constant</span>  <span class="nm">2     25</span>
<span class="ty">EOF</span>            <span class="ty">eof</span>               <span class="nm">2     39</span>`,
    changes: ["Source characters grouped into 30+ typed tokens", "Keywords (int, return) distinguished from identifiers", "Numeric literals tagged as numeric_constant", "Whitespace and comments eliminated — never reach the parser"],
    concept: "<strong>Key insight:</strong> The lexer is intentionally context-free. It does not know that <code>add</code> is a function — that's the parser and semantic analyzer's job. <strong>Lexing is O(n)</strong> in source length."
  },
  {
    id: 2, label: "Parser", cmd: "clang -ast-dump",
    desc: "Consumes the token stream and builds an Abstract Syntax Tree (AST). The grammar of C is encoded here. Syntax errors are caught at this stage.",
    inputLabel: "Token stream", outputLabel: "Abstract Syntax Tree",
    input: `<span class="cm">/* token stream from lexer */</span>
<span class="ty">kw_int</span> <span class="fn">add</span> <span class="op">(</span> <span class="ty">kw_int</span> <span class="fn">a</span> <span class="op">,</span> <span class="ty">kw_int</span> <span class="fn">b</span> <span class="op">)</span> <span class="op">{</span>
  <span class="kw">return</span> <span class="fn">a</span> <span class="op">+</span> <span class="fn">b</span> <span class="op">;</span>
<span class="op">}</span>
<span class="cm">/* ... */</span>`,
    output: `<span class="ty">TranslationUnitDecl</span>
├── <span class="ty">FunctionDecl</span> <span class="fn">add</span> <span class="st">'int (int, int)'</span>
│   ├── <span class="ty">ParmVarDecl</span> <span class="fn">a</span> <span class="st">'int'</span>
│   ├── <span class="ty">ParmVarDecl</span> <span class="fn">b</span> <span class="st">'int'</span>
│   └── <span class="ty">CompoundStmt</span>
│       └── <span class="ty">ReturnStmt</span>
│           └── <span class="ty">BinaryOperator</span> <span class="st">'int'</span> <span class="kw">'+'</span>
│               ├── <span class="ty">ImplicitCastExpr</span> <span class="st">'int'</span> &lt;LValueToRValue&gt;
│               │   └── <span class="ty">DeclRefExpr</span> <span class="st">'int'</span> lvalue <span class="fn">a</span>
│               └── <span class="ty">ImplicitCastExpr</span> <span class="st">'int'</span> &lt;LValueToRValue&gt;
│                   └── <span class="ty">DeclRefExpr</span> <span class="st">'int'</span> lvalue <span class="fn">b</span>
└── <span class="ty">FunctionDecl</span> <span class="fn">main</span> <span class="st">'int ()'</span>
    └── <span class="ty">CompoundStmt</span>
        ├── <span class="ty">DeclStmt</span>
        │   └── <span class="ty">VarDecl</span> <span class="fn">x</span> <span class="st">'int'</span>
        │       └── <span class="ty">CallExpr</span> <span class="st">'int'</span>
        │           ├── <span class="ty">ImplicitCastExpr</span> &lt;FunctionToPointerDecay&gt;
        │           │   └── <span class="ty">DeclRefExpr</span> <span class="fn">add</span>
        │           ├── <span class="ty">IntegerLiteral</span> <span class="st">'int'</span> <span class="nm">3</span>
        │           └── <span class="ty">IntegerLiteral</span> <span class="st">'int'</span> <span class="nm">4</span>
        └── <span class="ty">ReturnStmt</span>
            └── <span class="ty">ImplicitCastExpr</span>
                └── <span class="ty">DeclRefExpr</span> <span class="fn">x</span>`,
    changes: ["Flat token stream turned into a tree reflecting C grammar", "Operator precedence and associativity encoded in tree shape", "Implicit casts made explicit (LValueToRValue)", "Function call arguments linked to their callee declaration"],
    concept: "<strong>Key insight:</strong> The AST <em>is</em> the program's meaning, not its text. The same AST could be printed back as C, or compiled to RISC-V, or analyzed for bugs. All downstream passes work on this tree."
  },
  {
    id: 3, label: "Semantic", cmd: "clang -fsyntax-only",
    desc: "Type-checks the AST, builds the symbol table, resolves name references, and checks constraints that cannot be expressed in the grammar (type compatibility, undeclared variables, etc.).",
    inputLabel: "Untyped AST", outputLabel: "Annotated AST + Symbol Table",
    input: `<span class="cm">/* AST with unresolved references */</span>
<span class="ty">CallExpr</span>
  ├── <span class="ty">DeclRefExpr</span> name=<span class="st">"add"</span>     <span class="cm">← unresolved</span>
  ├── <span class="ty">IntegerLiteral</span> <span class="nm">3</span>
  └── <span class="ty">IntegerLiteral</span> <span class="nm">4</span>`,
    output: `<span class="cm">━━ SYMBOL TABLE ━━━━━━━━━━━━━━━━━━━━━━━━━━━━</span>
<span class="ty">Name    Type            Scope   Linkage</span>
<span class="fn">add</span>     <span class="ty">int(int,int)</span>    global  external
<span class="fn">main</span>    <span class="ty">int()</span>           global  external
<span class="fn">a</span>       <span class="ty">int</span>             add()   none
<span class="fn">b</span>       <span class="ty">int</span>             add()   none
<span class="fn">x</span>       <span class="ty">int</span>             main()  none

<span class="cm">━━ TYPE-ANNOTATED TREE ━━━━━━━━━━━━━━━━━━━━━</span>
<span class="ty">CallExpr</span> <span class="st">'int'</span>                   <span class="cm">← return type resolved</span>
  ├── <span class="ty">DeclRefExpr</span> <span class="fn">add</span> → <span class="ty">int(*)(int,int)</span> <span class="cm">← resolved</span>
  ├── <span class="ty">IntegerLiteral</span> <span class="nm">3</span> : <span class="ty">int</span>     <span class="cm">← arg 1 type matches param</span>
  └── <span class="ty">IntegerLiteral</span> <span class="nm">4</span> : <span class="ty">int</span>     <span class="cm">← arg 2 type matches param</span>

<span class="ty">VarDecl</span> <span class="fn">x</span> : <span class="ty">int</span>
  initializer: <span class="ty">CallExpr</span> : <span class="ty">int</span>   <span class="cm">← types compatible ✓</span>`,
    changes: ["All DeclRefExprs resolved to their declarations", "Every expression annotated with its type", "Symbol table built with scope and linkage info", "Argument/parameter type compatibility verified"],
    concept: "<strong>Key insight:</strong> The type system is enforced here, not in the grammar. C's grammar can parse <code>1 + \"hello\"</code> — semantic analysis rejects it. After this phase, the AST is complete and correct."
  },
  {
    id: 4, label: "LLVM IR", cmd: "clang -emit-llvm -S -O0",
    desc: "Lowers the AST to LLVM Intermediate Representation — a typed, SSA-based, target-independent assembly language. All optimizations operate on this IR.",
    inputLabel: "Typed AST", outputLabel: "LLVM IR (-O0, unoptimized)",
    input: `<span class="cm">/* Typed AST — both functions */</span>
<span class="ty">FunctionDecl</span> <span class="fn">add</span>: <span class="ty">int(int,int)</span>
<span class="ty">FunctionDecl</span> <span class="fn">main</span>: <span class="ty">int()</span>`,
    output: `<span class="cm">; ModuleID = 'test.c'</span>
<span class="kw">source_filename</span> = <span class="st">"test.c"</span>
<span class="kw">target datalayout</span> = <span class="st">"e-m:e-p270:32:32-p271:32:32-p272:64:64-i64:64-f80:128-n8:16:32:64-S128"</span>
<span class="kw">target triple</span> = <span class="st">"x86_64-pc-linux-gnu"</span>

<span class="kw">define</span> <span class="ty">i32</span> <span class="fn">@add</span>(<span class="ty">i32</span> <span class="nm">%0</span>, <span class="ty">i32</span> <span class="nm">%1</span>) #0 {
<span class="lb">entry:</span>
  <span class="nm">%a</span> = <span class="kw">alloca</span> <span class="ty">i32</span>, align <span class="nm">4</span>
  <span class="nm">%b</span> = <span class="kw">alloca</span> <span class="ty">i32</span>, align <span class="nm">4</span>
  <span class="kw">store</span> <span class="ty">i32</span> <span class="nm">%0</span>, <span class="ty">i32</span>* <span class="nm">%a</span>, align <span class="nm">4</span>
  <span class="kw">store</span> <span class="ty">i32</span> <span class="nm">%1</span>, <span class="ty">i32</span>* <span class="nm">%b</span>, align <span class="nm">4</span>
  <span class="nm">%2</span> = <span class="kw">load</span> <span class="ty">i32</span>, <span class="ty">i32</span>* <span class="nm">%a</span>, align <span class="nm">4</span>
  <span class="nm">%3</span> = <span class="kw">load</span> <span class="ty">i32</span>, <span class="ty">i32</span>* <span class="nm">%b</span>, align <span class="nm">4</span>
  <span class="nm">%4</span> = <span class="kw">add nsw</span> <span class="ty">i32</span> <span class="nm">%2</span>, <span class="nm">%3</span>
  <span class="kw">ret</span> <span class="ty">i32</span> <span class="nm">%4</span>
}

<span class="kw">define</span> <span class="ty">i32</span> <span class="fn">@main</span>() #0 {
<span class="lb">entry:</span>
  <span class="nm">%x</span> = <span class="kw">alloca</span> <span class="ty">i32</span>, align <span class="nm">4</span>
  <span class="nm">%0</span> = <span class="kw">call</span> <span class="ty">i32</span> <span class="fn">@add</span>(<span class="ty">i32</span> <span class="nm">3</span>, <span class="ty">i32</span> <span class="nm">4</span>)
  <span class="kw">store</span> <span class="ty">i32</span> <span class="nm">%0</span>, <span class="ty">i32</span>* <span class="nm">%x</span>, align <span class="nm">4</span>
  <span class="nm">%1</span> = <span class="kw">load</span> <span class="ty">i32</span>, <span class="ty">i32</span>* <span class="nm">%x</span>, align <span class="nm">4</span>
  <span class="kw">ret</span> <span class="ty">i32</span> <span class="nm">%1</span>
}

<span class="kw">attributes</span> #0 = { noinline nounwind ... }`,
    changes: ["Parameters spilled to alloca'd stack slots (O0 debug-friendly)", "Every variable becomes an alloca + store/load pair", "Function call preserved as @add(i32 3, i32 4)", "IR is target-independent — same IR compiles to x86, ARM, RISC-V"],
    concept: "<strong>Key insight:</strong> LLVM IR is the lingua franca of the optimizer. Every optimization pass reads and writes IR. The <strong>SSA form</strong> (each virtual register assigned once) makes dataflow analysis trivial."
  },
  {
    id: 5, label: "Optimizer", cmd: "clang -O2 (pass pipeline)",
    desc: "Runs dozens of transformation passes over the IR. Each pass has a specific job. The result is semantically equivalent but faster and smaller.",
    inputLabel: "Unoptimized IR (-O0)", outputLabel: "Optimized IR (-O2)",
    input: `<span class="kw">define</span> <span class="ty">i32</span> <span class="fn">@main</span>() {
<span class="lb">entry:</span>
  <span class="nm">%x</span> = <span class="kw">alloca</span> <span class="ty">i32</span>, align <span class="nm">4</span>
  <span class="nm">%0</span> = <span class="kw">call</span> <span class="ty">i32</span> <span class="fn">@add</span>(<span class="ty">i32</span> <span class="nm">3</span>, <span class="ty">i32</span> <span class="nm">4</span>)
  <span class="kw">store</span> <span class="ty">i32</span> <span class="nm">%0</span>, <span class="ty">i32</span>* <span class="nm">%x</span>
  <span class="nm">%1</span> = <span class="kw">load</span> <span class="ty">i32</span>, <span class="ty">i32</span>* <span class="nm">%x</span>
  <span class="kw">ret</span> <span class="ty">i32</span> <span class="nm">%1</span>
}`,
    output: `<span class="cm">; After mem2reg: alloca/load/store → SSA registers</span>
<span class="cm">; After inlining: @add call expanded inline</span>
<span class="cm">; After constant folding: 3+4 = 7</span>
<span class="cm">; After DCE: everything removed, just return 7</span>

<span class="kw">define</span> <span class="ty">i32</span> <span class="fn">@main</span>() #0 {
  <span class="kw">ret</span> <span class="ty">i32</span> <span class="nm">7</span>
}

<span class="cm">; @add is now dead (inlined everywhere) — removed entirely</span>
<span class="cm">; Entire computation happens at COMPILE TIME</span>`,
    changes: ["mem2reg: stack allocas promoted to SSA registers", "Function inlining: @add body substituted at call site", "Constant folding: add(3,4) evaluated to 7 at compile time", "Dead code elimination: dead store/load chain removed", "Function @add removed (no remaining callers)"],
    concept: "<strong>Key insight:</strong> The optimizer is <em>semantics-preserving</em> — it can only transform code if the observable behavior stays identical. That's why it can collapse <code>add(3,4)</code> → <code>7</code> but not <code>add(x,y)</code> → anything."
  },
  {
    id: 6, label: "Codegen", cmd: "llc -O2",
    desc: "Translates optimized IR to target-specific machine instructions. Handles instruction selection, register allocation, and instruction scheduling.",
    inputLabel: "Optimized LLVM IR", outputLabel: "x86-64 Assembly (.s)",
    input: `<span class="kw">define</span> <span class="ty">i32</span> <span class="fn">@main</span>() {
  <span class="kw">ret</span> <span class="ty">i32</span> <span class="nm">7</span>
}`,
    output: `<span class="cm">        .text</span>
<span class="cm">        .globl  main</span>
<span class="cm">        .type   main, @function</span>
<span class="fn">main</span>:
<span class="cm">        .cfi_startproc</span>
        <span class="kw">endbr64</span>                     <span class="cm"># CET: indirect branch tracking</span>
        <span class="kw">movl</span>    $<span class="nm">7</span>, <span class="nm">%eax</span>            <span class="cm"># return value = 7 (constant)</span>
        <span class="kw">ret</span>                         <span class="cm"># return to caller</span>
<span class="cm">        .cfi_endproc</span>
<span class="cm">.Lfunc_end0:</span>
        <span class="kw">.size</span>   main, .Lfunc_end0-main

<span class="cm">; @add was fully inlined — no function generated</span>

<span class="cm">; For comparison: -O0 version of add():</span>
<span class="cm">;   push   %rbp</span>
<span class="cm">;   mov    %rsp,%rbp</span>
<span class="cm">;   mov    %edi,-0x4(%rbp)   ; spill a</span>
<span class="cm">;   mov    %esi,-0x8(%rbp)   ; spill b</span>
<span class="cm">;   mov    -0x4(%rbp),%edx   ; reload a</span>
<span class="cm">;   mov    -0x8(%rbp),%eax   ; reload b</span>
<span class="cm">;   add    %edx,%eax         ; a + b</span>
<span class="cm">;   pop    %rbp</span>
<span class="cm">;   ret</span>`,
    changes: ["IR ret i32 7 → movl $7, %eax; ret (ABI: return value in eax)", "Register allocator assigned physical register eax (no spills needed)", "endbr64 added for Intel CET security feature", "No function prologue/epilogue needed — leaf function with no locals"],
    concept: "<strong>Key insight:</strong> Codegen must obey the <strong>System V AMD64 ABI</strong>: args in rdi,rsi,rdx,rcx,r8,r9; return in rax; callee-saves rbx,rbp,r12-r15. Violating the ABI breaks calling code."
  },
  {
    id: 7, label: "Assembler", cmd: "as / llvm-mc",
    desc: "Translates assembly mnemonics to binary machine code, builds the symbol table, and outputs an ELF object file (.o) with relocatable code.",
    inputLabel: "Assembly (.s)", outputLabel: "Object file (.o) — ELF sections",
    input: `<span class="fn">main</span>:
        <span class="kw">endbr64</span>
        <span class="kw">movl</span>    $<span class="nm">7</span>, <span class="nm">%eax</span>
        <span class="kw">ret</span>`,
    output: `<span class="cm">━━ SECTION HEADERS (readelf -S test.o) ━━━━━━━━━━━━━━━</span>
<span class="ty">Nr  Name          Type     Addr     Off    Size   Flags</span>
<span class="nm"> 0</span>  <span class="fn">&lt;null&gt;</span>        NULL     000000   000000 000000
<span class="nm"> 1</span>  <span class="fn">.text</span>         PROGBITS 000000   000040 000008 AX
<span class="nm"> 2</span>  <span class="fn">.data</span>         PROGBITS 000000   000048 000000 WA
<span class="nm"> 3</span>  <span class="fn">.bss</span>          NOBITS   000000   000048 000000 WA
<span class="nm"> 4</span>  <span class="fn">.comment</span>      PROGBITS 000000   000048 00001c
<span class="nm"> 5</span>  <span class="fn">.note.GNU-stack</span>  NOTE  000000   000064 000000
<span class="nm"> 6</span>  <span class="fn">.eh_frame</span>     PROGBITS 000000   000068 000038 A
<span class="nm"> 7</span>  <span class="fn">.symtab</span>       SYMTAB   000000   0000a0 000060
<span class="nm"> 8</span>  <span class="fn">.strtab</span>       STRTAB   000000   000100 000011
<span class="nm"> 9</span>  <span class="fn">.shstrtab</span>     STRTAB   000000   000111 000054

<span class="cm">━━ SYMBOL TABLE (readelf -s test.o) ━━━━━━━━━━━━━━━━━</span>
<span class="ty">Num  Value     Size  Type    Bind    Vis     Ndx  Name</span>
<span class="nm">  0</span>  00000000  0     NOTYPE  LOCAL   DEFAULT UND
<span class="nm">  1</span>  00000000  0     FILE    LOCAL   DEFAULT ABS  test.c
<span class="nm">  2</span>  00000000  0     SECTION LOCAL   DEFAULT   1
<span class="nm">  3</span>  <span class="fn">00000000</span>  <span class="nm">8</span>     FUNC    <span class="tag-def">GLOBAL</span>  DEFAULT   1  <span class="fn">main</span>

<span class="cm">━━ DISASSEMBLY (.text) ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━</span>
<span class="nm">0000</span>: <span class="nm">f3 0f 1e fa</span>   <span class="kw">endbr64</span>
<span class="nm">0004</span>: <span class="nm">b8 07 00 00 00</span> <span class="kw">movl</span>  $<span class="nm">0x7</span>, <span class="nm">%eax</span>
<span class="nm">0009</span>: <span class="nm">c3</span>            <span class="kw">ret</span>`,
    changes: ["Assembly mnemonics encoded to binary (endbr64→f30f1efa, ret→c3)", "Symbol table populated: main at offset 0x0, size 8 bytes, GLOBAL", ".text section contains 8 bytes of machine code", "Addresses are file-relative (0x0000) — not yet virtual addresses"],
    concept: "<strong>Key insight:</strong> The object file uses <em>relocatable</em> addresses. <code>main</code> is at offset 0 in .text — its real virtual address is assigned by the <strong>linker</strong>."
  },
  {
    id: 8, label: "Linker/ELF", cmd: "ld / lld",
    desc: "Combines multiple .o files, resolves symbol references, assigns final virtual addresses, applies relocations, and writes the final ELF executable.",
    inputLabel: "Object files (.o)", outputLabel: "ELF executable",
    input: `<span class="cm">ld test.o -o test \\</span>
<span class="cm">   /usr/lib/x86_64-linux-gnu/crt1.o \\</span>
<span class="cm">   /usr/lib/x86_64-linux-gnu/crti.o \\</span>
<span class="cm">   -lc \\</span>
<span class="cm">   /usr/lib/x86_64-linux-gnu/crtn.o</span>`,
    output: null, // special — rendered via tabs
    changes: ["Symbol resolution: main found in test.o, _start in crt1.o", "Virtual addresses assigned: .text at 0x401000, .data at 0x402000", "Relocations applied: call targets patched with final addresses", "ELF program headers created: two PT_LOAD segments"],
    concept: "<strong>Key insight:</strong> The linker is the last step that understands code as code. After linking, the binary is a flat sequence of bytes with virtual addresses — the OS loader just maps it into memory and jumps to the entry point.",
    linkerTabs: true
  }
];

// ═══════════════════════════════════════════════════════════
// OPTIMIZATIONS DATA
// ═══════════════════════════════════════════════════════════

const TARGET_LLVM_IR = {
  x86:   `target datalayout = <span class="st">"e-m:e-p270:32:32-p271:32:32-p272:64:64-i64:64-f80:128-n8:16:32:64-S128"</span>
target triple = <span class="st">"x86_64-pc-linux-gnu"</span>`,
  riscv: `target datalayout = <span class="st">"e-m:e-p:64:64-i64:64-i128:128-n32:64-S128"</span>
target triple = <span class="st">"riscv64-unknown-linux-gnu"</span>`,
  arm:   `target datalayout = <span class="st">"e-m:e-i8:8:32-i16:16:32-i64:64-i128:128-n32:64-S128"</span>
target triple = <span class="st">"aarch64-unknown-linux-gnu"</span>`,
};
