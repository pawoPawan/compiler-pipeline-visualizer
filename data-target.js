// ═══════════════════════════════════════════════════════════
// DATA: Target Metadata, Codegen, Assembler, Linker
// ═══════════════════════════════════════════════════════════
const TARGET_META = {
  x86:   { triple: 'x86_64-pc-linux-gnu',     abi: 'System V AMD64 ABI',     cc: 'GCC / Clang',  retReg: 'rax / eax' },
  riscv: { triple: 'riscv64-unknown-linux-gnu', abi: 'RISC-V LP64D ABI',      cc: 'GCC / LLVM',   retReg: 'a0' },
  arm:   { triple: 'aarch64-unknown-linux-gnu', abi: 'AAPCS64 ABI',           cc: 'GCC / Clang',  retReg: 'x0 / w0' },
};

const TARGET_CODEGEN = {
  x86: {
    cmd: 'llc -mtriple=x86_64-pc-linux-gnu -O2',
    input: `<span class="kw">define</span> <span class="ty">i32</span> <span class="fn">@main</span>() {
  <span class="kw">ret</span> <span class="ty">i32</span> <span class="nm">7</span>
}`,
    output: `<span class="cm">        .text</span>
<span class="cm">        .globl  main</span>
<span class="cm">        .type   main, @function</span>
<span class="fn">main</span>:
<span class="cm">        .cfi_startproc</span>
        <span class="kw">endbr64</span>                     <span class="cm"># CET: indirect branch tracking</span>
        <span class="kw">movl</span>    $<span class="nm">7</span>, <span class="nm">%eax</span>            <span class="cm"># return value in eax (System V ABI)</span>
        <span class="kw">ret</span>                         <span class="cm"># pops return addr, jumps to caller</span>
<span class="cm">        .cfi_endproc</span>
<span class="cm">.Lfunc_end0:</span>
        <span class="kw">.size</span>   main, .Lfunc_end0-main

<span class="cm">; -O0 add() for reference:</span>
<span class="cm">;   push   %rbp          ; save frame ptr</span>
<span class="cm">;   mov    %rsp,%rbp</span>
<span class="cm">;   mov    %edi,-4(%rbp) ; spill arg a</span>
<span class="cm">;   mov    %esi,-8(%rbp) ; spill arg b</span>
<span class="cm">;   mov    -4(%rbp),%edx ; reload a</span>
<span class="cm">;   mov    -8(%rbp),%eax ; reload b</span>
<span class="cm">;   add    %edx,%eax     ; a + b → eax</span>
<span class="cm">;   pop    %rbp</span>
<span class="cm">;   ret</span>`,
    changes: [
      'ret i32 7 → movl $7, %eax; ret  (return value in eax, System V AMD64 ABI)',
      'endbr64 inserted for Intel CET (Control-flow Enforcement Technology)',
      'No prologue/epilogue — leaf function with no locals or calls',
      'Args passed in rdi, rsi, rdx, rcx, r8, r9 (integer); xmm0-7 (float)',
    ],
    concept: '<strong>System V AMD64 ABI:</strong> Integer args in rdi/rsi/rdx/rcx/r8/r9, return in rax. Callee-saves: rbx, rbp, r12–r15. Red zone: 128 bytes below rsp usable without adjusting stack.',
  },
  riscv: {
    cmd: 'llc -mtriple=riscv64-unknown-linux-gnu -mattr=+m,+a,+f,+d,+c -O2',
    input: `<span class="kw">define</span> <span class="ty">i32</span> <span class="fn">@main</span>() {
  <span class="kw">ret</span> <span class="ty">i32</span> <span class="nm">7</span>
}`,
    output: `<span class="cm">        .text</span>
<span class="cm">        .globl  main</span>
<span class="cm">        .type   main, @function</span>
<span class="fn">main</span>:
<span class="cm">        .cfi_startproc</span>
        <span class="kw">li</span>      <span class="nm">a0</span>, <span class="nm">7</span>             <span class="cm"># load immediate 7 into a0 (return reg)</span>
        <span class="kw">ret</span>                       <span class="cm"># pseudoinstruction: jalr x0, ra, 0</span>
<span class="cm">        .cfi_endproc</span>
<span class="cm">.Lfunc_end0:</span>
        <span class="kw">.size</span>   main, .Lfunc_end0-main

<span class="cm">; -O0 add() for reference (rv64gc):</span>
<span class="cm">;   addi   sp, sp, -32     ; allocate stack frame</span>
<span class="cm">;   sd     ra, 24(sp)      ; save return address</span>
<span class="cm">;   sd     s0, 16(sp)      ; save frame pointer</span>
<span class="cm">;   addi   s0, sp, 32      ; set frame pointer</span>
<span class="cm">;   sw     a0, -20(s0)     ; spill arg a (a0)</span>
<span class="cm">;   sw     a1, -24(s0)     ; spill arg b (a1)</span>
<span class="cm">;   lw     a1, -20(s0)     ; reload a</span>
<span class="cm">;   lw     a0, -24(s0)     ; reload b</span>
<span class="cm">;   addw   a0, a1, a0      ; 32-bit add → a0</span>
<span class="cm">;   ld     ra, 24(sp)      ; restore ra</span>
<span class="cm">;   ld     s0, 16(sp)      ; restore fp</span>
<span class="cm">;   addi   sp, sp, 32      ; deallocate frame</span>
<span class="cm">;   ret</span>`,
    changes: [
      'ret i32 7 → li a0, 7; ret  (return value in a0, RISC-V LP64D ABI)',
      'li is a pseudoinstruction: assembler emits addi a0, x0, 7',
      'ret is a pseudoinstruction: expands to jalr x0, ra, 0  (jump to return address)',
      'No stack frame needed — leaf function; ra not modified',
    ],
    concept: '<strong>RISC-V LP64D ABI:</strong> Integer args in a0–a7, return in a0 (a1 for 128-bit). Float args in fa0–fa7. Callee-saves: s0–s11, fs0–fs11. ra (x1) holds return address. All instructions are 32-bit (or 16-bit with C extension).',
  },
  arm: {
    cmd: 'llc -mtriple=aarch64-unknown-linux-gnu -O2',
    input: `<span class="kw">define</span> <span class="ty">i32</span> <span class="fn">@main</span>() {
  <span class="kw">ret</span> <span class="ty">i32</span> <span class="nm">7</span>
}`,
    output: `<span class="cm">        .text</span>
<span class="cm">        .globl  main</span>
<span class="cm">        .type   main, @function</span>
<span class="fn">main</span>:
<span class="cm">        .cfi_startproc</span>
        <span class="kw">mov</span>     <span class="nm">w0</span>, #<span class="nm">7</span>            <span class="cm"># return value in w0 (low 32 bits of x0)</span>
        <span class="kw">ret</span>                       <span class="cm"># return to address in lr (x30)</span>
<span class="cm">        .cfi_endproc</span>
<span class="cm">.Lfunc_end0:</span>
        <span class="kw">.size</span>   main, .Lfunc_end0-main

<span class="cm">; -O0 add() for reference (AArch64):</span>
<span class="cm">;   stp    x29, x30, [sp, #-16]!  ; push {fp, lr}</span>
<span class="cm">;   mov    x29, sp                 ; set frame pointer</span>
<span class="cm">;   str    w0, [sp, #12]           ; spill arg a</span>
<span class="cm">;   str    w1, [sp, #8]            ; spill arg b</span>
<span class="cm">;   ldr    w1, [sp, #12]           ; reload a</span>
<span class="cm">;   ldr    w0, [sp, #8]            ; reload b</span>
<span class="cm">;   add    w0, w1, w0              ; a + b → w0</span>
<span class="cm">;   ldp    x29, x30, [sp], #16     ; pop {fp, lr}</span>
<span class="cm">;   ret</span>`,
    changes: [
      'ret i32 7 → mov w0, #7; ret  (return value in w0/x0, AAPCS64)',
      'w0 is the 32-bit view of x0 (AArch64 has 32/64-bit register aliases)',
      'ret branches to address in lr (x30, link register)',
      'No stp/ldp frame setup — leaf function saves no registers',
    ],
    concept: '<strong>AAPCS64 ABI:</strong> Integer args in x0–x7, return in x0. Float args in v0–v7. Callee-saves: x19–x28, x29 (frame pointer), x30 (link register). stp/ldp can push/pop register pairs in one instruction.',
  },
};

const TARGET_ASSEMBLER = {
  x86: `<span class="cm">━━ SECTION HEADERS (readelf -S test.o) ━━━━━━━━━━━━━━━</span>
<span class="ty">Nr  Name          Type     Addr     Off    Size   Flags</span>
<span class="nm"> 1</span>  <span class="fn">.text</span>         PROGBITS 000000   000040 00000a AX
<span class="nm"> 2</span>  <span class="fn">.data</span>         PROGBITS 000000   00004a 000000 WA
<span class="nm"> 3</span>  <span class="fn">.bss</span>          NOBITS   000000   00004a 000000 WA
<span class="nm"> 6</span>  <span class="fn">.eh_frame</span>     PROGBITS 000000   000068 000038 A
<span class="nm"> 7</span>  <span class="fn">.symtab</span>       SYMTAB   000000   0000a0 000060

<span class="cm">━━ SYMBOL TABLE (readelf -s test.o) ━━━━━━━━━━━━━━━━━</span>
<span class="ty">Num  Value     Size  Type    Bind    Ndx  Name</span>
<span class="nm">  3</span>  <span class="fn">00000000</span>  <span class="nm">10</span>    FUNC    <span class="tag-def">GLOBAL</span>  1    <span class="fn">main</span>

<span class="cm">━━ DISASSEMBLY (.text, x86-64) ━━━━━━━━━━━━━━━━━━━━━━</span>
<span class="nm">0000</span>: <span class="nm">f3 0f 1e fa</span>      <span class="kw">endbr64</span>
<span class="nm">0004</span>: <span class="nm">b8 07 00 00 00</span>   <span class="kw">movl</span>    $<span class="nm">0x7</span>, <span class="nm">%eax</span>
<span class="nm">0009</span>: <span class="nm">c3</span>               <span class="kw">ret</span>`,

  riscv: `<span class="cm">━━ SECTION HEADERS (readelf -S test.o) ━━━━━━━━━━━━━━━</span>
<span class="ty">Nr  Name          Type     Addr     Off    Size   Flags</span>
<span class="nm"> 1</span>  <span class="fn">.text</span>         PROGBITS 000000   000040 000008 AX
<span class="nm"> 2</span>  <span class="fn">.data</span>         PROGBITS 000000   000048 000000 WA
<span class="nm"> 3</span>  <span class="fn">.bss</span>          NOBITS   000000   000048 000000 WA
<span class="nm"> 6</span>  <span class="fn">.eh_frame</span>     PROGBITS 000000   000060 000030 A
<span class="nm"> 7</span>  <span class="fn">.symtab</span>       SYMTAB   000000   000090 000060
<span class="nm"> 8</span>  <span class="fn">.riscv.attributes</span> GNU_ATTRIBUTES 0 0000f0 000026

<span class="cm">━━ SYMBOL TABLE (readelf -s test.o) ━━━━━━━━━━━━━━━━━</span>
<span class="ty">Num  Value     Size  Type    Bind    Ndx  Name</span>
<span class="nm">  3</span>  <span class="fn">00000000</span>  <span class="nm">8</span>     FUNC    <span class="tag-def">GLOBAL</span>  1    <span class="fn">main</span>

<span class="cm">━━ DISASSEMBLY (.text, rv64gc) ━━━━━━━━━━━━━━━━━━━━━━</span>
<span class="nm">0000</span>: <span class="nm">45 45</span>            <span class="kw">li</span>      <span class="nm">a0</span>, <span class="nm">7</span>         <span class="cm"># C.LI compressed (RVC)</span>
<span class="nm">0002</span>: <span class="nm">82 80</span>            <span class="kw">ret</span>                   <span class="cm"># C.JR ra (compressed)</span>
<span class="cm">; With RVC extension: 4-byte add() compressed to 2-byte instructions</span>
<span class="cm">; Without RVC (rv64im): li=4B (addi a0,x0,7), ret=4B (jalr x0,ra,0)</span>`,

  arm: `<span class="cm">━━ SECTION HEADERS (readelf -S test.o) ━━━━━━━━━━━━━━━</span>
<span class="ty">Nr  Name          Type     Addr     Off    Size   Flags</span>
<span class="nm"> 1</span>  <span class="fn">.text</span>         PROGBITS 000000   000040 000008 AX
<span class="nm"> 2</span>  <span class="fn">.data</span>         PROGBITS 000000   000048 000000 WA
<span class="nm"> 3</span>  <span class="fn">.bss</span>          NOBITS   000000   000048 000000 WA
<span class="nm"> 6</span>  <span class="fn">.eh_frame</span>     PROGBITS 000000   000060 000038 A
<span class="nm"> 7</span>  <span class="fn">.symtab</span>       SYMTAB   000000   000098 000060

<span class="cm">━━ SYMBOL TABLE (readelf -s test.o) ━━━━━━━━━━━━━━━━━</span>
<span class="ty">Num  Value     Size  Type    Bind    Ndx  Name</span>
<span class="nm">  3</span>  <span class="fn">00000000</span>  <span class="nm">8</span>     FUNC    <span class="tag-def">GLOBAL</span>  1    <span class="fn">main</span>

<span class="cm">━━ DISASSEMBLY (.text, AArch64) ━━━━━━━━━━━━━━━━━━━━━</span>
<span class="nm">0000</span>: <span class="nm">e0 00 80 52</span>      <span class="kw">mov</span>     <span class="nm">w0</span>, #<span class="nm">0x7</span>
<span class="nm">0004</span>: <span class="nm">c0 03 5f d6</span>      <span class="kw">ret</span>
<span class="cm">; All AArch64 instructions are fixed 32-bit width</span>
<span class="cm">; mov w0,#7 encoded as MOVZ W0,#7 (zero-extend into x0)</span>`,
};

const TARGET_LINKER = {
  x86: {
    symTables: `<span class="cm">── test.o ─────────────────────────────────────────────────</span>
<span class="ty">Sym   Value     Sz  Type  Bind    Ndx  Name</span>
  0   00000000   0  NOTYPE  LOCAL   UND  (null)
  1   00000000   0  FILE    LOCAL   ABS  test.c
  2   <span class="tag-def">00000000  10  FUNC    GLOBAL    1  main</span>     <span class="cm">← 10 bytes (endbr64+movl+ret)</span>

<span class="cm">── crt1.o (libc startup) ──────────────────────────────────</span>
  1   <span class="tag-def">00000000  35  FUNC    GLOBAL    1  _start</span>    <span class="cm">← entry point</span>
  2   <span class="tag-und">00000000   0  NOTYPE  GLOBAL  UND  main</span>      <span class="cm">← calls main()</span>
  3   <span class="tag-und">00000000   0  NOTYPE  GLOBAL  UND  __libc_start_main</span>

<span class="cm">── libc.so.6 (glibc) ──────────────────────────────────────</span>
  ... <span class="tag-def">GLOBAL  FUNC  __libc_start_main</span>
  ... <span class="tag-def">GLOBAL  FUNC  printf, exit, malloc ...</span>`,

    symResolution: `<span class="cm">Pass 1: Scan object files left-to-right (x86-64 ELF64)</span>

  <span class="fn">test.o</span>:
    + DEFINE <span class="tag-def">main</span>              (GLOBAL, FUNC, test.o:.text+0x0, size=10)

  <span class="fn">crt1.o</span>:
    + DEFINE <span class="tag-def">_start</span>            (GLOBAL, FUNC, crt1.o:.text+0x0)
    ? NEED   <span class="tag-und">main</span>             → resolved: test.o ✓
    ? NEED   <span class="tag-und">__libc_start_main</span> → search libs...

  <span class="fn">libc.so.6</span>:
    + DEFINE <span class="tag-def">__libc_start_main</span> (GLOBAL, FUNC, dynamic) → resolves ✓
    + DEFINE <span class="tag-def">printf, exit ...</span>

<span class="cm">Pass 2: Verify — all references resolved</span>
  <span class="green">✓</span> main              → test.o:.text+0x0
  <span class="green">✓</span> _start            → crt1.o:.text+0x0
  <span class="green">✓</span> __libc_start_main → libc.so.6 (PLT stub at link time)
  <span class="green">All 3 undefined references resolved. No linker errors.</span>`,

    sectionMerge: `<span class="cm">Linker script: LOAD_ADDR=0x400000, .text at 0x401000 (page-aligned)</span>

<span class="cm">── .text (executable, SHF_ALLOC|SHF_EXECINSTR) ───────────────</span>
<span class="ty">Input              VMA        Size   Content</span>
<span class="fn">crt1.o:.text</span>      <span class="nm">0x401000</span>   0x023  _start prologue
<span class="fn">crti.o:.text</span>      <span class="nm">0x401023</span>   0x010  frame_dummy
<span class="fn">test.o:.text</span>      <span class="nm">0x401033</span>   0x00a  main: endbr64; movl $7,%eax; ret
<span class="fn">crtn.o:.text</span>      <span class="nm">0x40103d</span>   0x005  frame termination

<span class="cm">── .plt (Procedure Linkage Table) ─────────────────────────────</span>
<span class="fn">__libc_start_main</span> <span class="nm">0x401040</span>   0x010  PLT stub → GOT entry

<span class="cm">── .rodata (read-only data) ───────────────────────────────────</span>
<span class="cm">(empty — no string literals in our program)</span>

<span class="cm">── Final symbol addresses ─────────────────────────────────────</span>
<span class="fn">_start</span>              <span class="nm">0x401000</span>
<span class="fn">main</span>                <span class="nm">0x401033</span>`,

    elfLayout: `<span class="cm">── ELF Header (x86-64, ET_EXEC) ───────────────────────────────</span>
  Magic:        7f 45 4c 46  (<span class="st">\\x7fELF</span>)
  Class:        ELF64
  Data:         Little-endian
  Machine:      x86-64  (EM_X86_64 = 62)
  Type:         ET_EXEC (executable)
  Entry:        <span class="nm">0x401000</span>  (<span class="fn">_start</span>)
  Flags:        0x0

<span class="cm">── Program Headers (segments) ─────────────────────────────────</span>
<span class="ty">Type      VirtAddr   PhysAddr   FileSiz  MemSiz  Flg</span>
PHDR      0x400040   0x400040   0x01f8   0x01f8  R
INTERP    0x400238   0x400238   0x001c   0x001c  R    <span class="cm">/lib64/ld-linux-x86-64.so.2</span>
<span class="fn">LOAD</span>      <span class="nm">0x400000</span>   0x400000   0x0548   0x0548  <span class="kw">R E</span> <span class="cm">← .text (exec)</span>
<span class="fn">LOAD</span>      <span class="nm">0x600e10</span>   0x600e10   0x0228   0x0230  <span class="kw">RW</span>  <span class="cm">← .data + .bss</span>
DYNAMIC   0x600e28   0x600e28   0x01d0   0x01d0  RW
GNU_STACK 0x000000   0x000000   0x0000   0x0000  RW   <span class="cm">← NX stack (no exec)</span>

<span class="cm">── Relocations applied (R_X86_64_PC32) ────────────────────────</span>
<span class="ty">Offset     Type              Symbol              Addend</span>
0x401028   R_X86_64_PLT32    __libc_start_main   -4
<span class="cm">; Formula: S + A - P → patch call target to PLT stub</span>

<span class="cm">── Execution flow ──────────────────────────────────────────────</span>
  OS maps LOAD segments → ld-linux-x86-64.so.2 resolves libc.so.6
  Jumps to 0x401000 (_start) → calls __libc_start_main(main,argc,argv)
  main() returns 7 → exit(7) → kernel sys_exit`
  },

  riscv: {
    symTables: `<span class="cm">── test.o (rv64gc) ─────────────────────────────────────────────</span>
<span class="ty">Sym   Value     Sz  Type  Bind    Ndx  Name</span>
  0   00000000   0  NOTYPE  LOCAL   UND  (null)
  1   00000000   0  FILE    LOCAL   ABS  test.c
  2   <span class="tag-def">00000000   8  FUNC    GLOBAL    1  main</span>  <span class="cm">← 8 bytes: c.li a0,7 + c.jr ra (RVC)</span>
  3   00000000  38  GNU_ATTRIBUTES ...       <span class="cm">← .riscv.attributes</span>

<span class="cm">── crt1.o (RISC-V libc startup) ───────────────────────────────</span>
  1   <span class="tag-def">00000000  60  FUNC    GLOBAL    1  _start</span>
  2   <span class="tag-und">00000000   0  NOTYPE  GLOBAL  UND  main</span>
  3   <span class="tag-und">00000000   0  NOTYPE  GLOBAL  UND  __libc_start_main</span>

<span class="cm">── libc.so.6 (glibc RISC-V) ───────────────────────────────────</span>
  ... <span class="tag-def">GLOBAL  FUNC  __libc_start_main</span>`,

    symResolution: `<span class="cm">Pass 1: Scan object files (RISC-V LP64D ABI)</span>

  <span class="fn">test.o</span>:
    + DEFINE <span class="tag-def">main</span>              (GLOBAL, FUNC, .text+0x0, size=8)
    <span class="cm">  .riscv.attributes: ISA=rv64gc, ABI=lp64d</span>

  <span class="fn">crt1.o</span>:
    + DEFINE <span class="tag-def">_start</span>            (GLOBAL, FUNC, .text+0x0)
    ? NEED   <span class="tag-und">main</span>             → resolved: test.o ✓
    ? NEED   <span class="tag-und">__libc_start_main</span> → search libs...

  <span class="fn">libc.so.6</span>:
    + DEFINE <span class="tag-def">__libc_start_main</span> (dynamic) → resolves ✓

<span class="cm">ISA compatibility check:</span>
  test.o: rv64gc (base + M + A + F + D + C)
  crt1.o: rv64gc  → <span class="green">compatible ✓</span>
  <span class="cm">Linker merges .riscv.attributes sections to record merged ISA</span>

<span class="cm">Pass 2: All references resolved</span>
  <span class="green">✓</span> main              → test.o:.text+0x0
  <span class="green">✓</span> _start            → crt1.o:.text+0x0
  <span class="green">✓</span> __libc_start_main → libc.so.6 (PLT)`,

    sectionMerge: `<span class="cm">Linker script: .text at 0x10000 (RISC-V typical), page=4KB</span>

<span class="cm">── .text (SHF_ALLOC|SHF_EXECINSTR) ───────────────────────────</span>
<span class="ty">Input              VMA        Size   Content</span>
<span class="fn">crt1.o:.text</span>      <span class="nm">0x10000</span>    0x03c  _start (RISC-V prologue)
<span class="fn">test.o:.text</span>      <span class="nm">0x1003c</span>    0x004  main: c.li a0,7; c.jr ra  (RVC, 2+2 bytes)

<span class="cm">── .plt (RISC-V PLT stubs, AUIPC+JALR pairs) ─────────────────</span>
<span class="fn">__libc_start_main</span> <span class="nm">0x10040</span>    0x010  auipc t3,0; l[wd] t3,N(t3); jalr t1,t3

<span class="cm">── .riscv.attributes (non-allocatable, ABI record) ───────────</span>
<span class="cm">  ISA: rv64gc, ABI: lp64d — recorded for loader/debugger</span>

<span class="cm">── Final symbol addresses ─────────────────────────────────────</span>
<span class="fn">_start</span>              <span class="nm">0x010000</span>
<span class="fn">main</span>                <span class="nm">0x01003c</span>`,

    elfLayout: `<span class="cm">── ELF Header (RISC-V 64-bit, ET_EXEC) ────────────────────────</span>
  Magic:        7f 45 4c 46  (<span class="st">\\x7fELF</span>)
  Class:        ELF64
  Data:         Little-endian
  Machine:      RISC-V  (EM_RISCV = 243)
  Type:         ET_EXEC
  Entry:        <span class="nm">0x010000</span>  (<span class="fn">_start</span>)
  Flags:        0x5   <span class="cm">← EF_RISCV_RVC (0x1) | EF_RISCV_FLOAT_ABI_DOUBLE (0x4)</span>

<span class="cm">── Program Headers ─────────────────────────────────────────────</span>
<span class="ty">Type      VirtAddr   FileSiz  MemSiz  Flg</span>
PHDR      0x000040   0x01c0   0x01c0  R
INTERP    0x000200   0x001b   0x001b  R    <span class="cm">/lib/ld-linux-riscv64-lp64d.so.1</span>
<span class="fn">LOAD</span>      <span class="nm">0x010000</span>   0x0080   0x0080  <span class="kw">R E</span> <span class="cm">← .text</span>
<span class="fn">LOAD</span>      <span class="nm">0x011000</span>   0x0200   0x0210  <span class="kw">RW</span>  <span class="cm">← .data + .bss</span>
DYNAMIC   0x011008   0x01b0   0x01b0  RW
GNU_STACK 0x000000   0x0000   0x0000  RW   <span class="cm">← NX stack</span>

<span class="cm">── Relocations applied (RISC-V relocation pairs) ──────────────</span>
<span class="ty">Offset     Type                    Symbol              Addend</span>
0x010008   R_RISCV_CALL            __libc_start_main   0
<span class="cm">; R_RISCV_CALL = pair: R_RISCV_JAL (or AUIPC+JALR) + R_RISCV_RELAX</span>
<span class="cm">; RELAX allows linker to shrink AUIPC+JALR → C.JAL if within ±1MB</span>

<span class="cm">── Execution flow ──────────────────────────────────────────────</span>
  OS maps LOAD segments → ld-linux-riscv64-lp64d.so.1 resolves libc
  Jumps to 0x010000 (_start) → calls __libc_start_main(main,argc,argv)
  main(): li a0,7; ret → a0=7 → exit(7) → ecall sys_exit`
  },

  arm: {
    symTables: `<span class="cm">── test.o (AArch64) ────────────────────────────────────────────</span>
<span class="ty">Sym   Value     Sz  Type  Bind    Ndx  Name</span>
  0   00000000   0  NOTYPE  LOCAL   UND  (null)
  1   00000000   0  FILE    LOCAL   ABS  test.c
  2   <span class="tag-def">00000000   8  FUNC    GLOBAL    1  main</span>  <span class="cm">← 8 bytes: mov w0,#7 + ret</span>

<span class="cm">── crt1.o (AArch64 libc startup) ──────────────────────────────</span>
  1   <span class="tag-def">00000000  48  FUNC    GLOBAL    1  _start</span>
  2   <span class="tag-und">00000000   0  NOTYPE  GLOBAL  UND  main</span>
  3   <span class="tag-und">00000000   0  NOTYPE  GLOBAL  UND  __libc_start_main</span>

<span class="cm">── libc.so.6 (glibc AArch64) ──────────────────────────────────</span>
  ... <span class="tag-def">GLOBAL  FUNC  __libc_start_main</span>`,

    symResolution: `<span class="cm">Pass 1: Scan object files (AArch64 AAPCS64)</span>

  <span class="fn">test.o</span>:
    + DEFINE <span class="tag-def">main</span>              (GLOBAL, FUNC, .text+0x0, size=8)

  <span class="fn">crt1.o</span>:
    + DEFINE <span class="tag-def">_start</span>            (GLOBAL, FUNC, .text+0x0, size=48)
    ? NEED   <span class="tag-und">main</span>             → resolved: test.o ✓
    ? NEED   <span class="tag-und">__libc_start_main</span> → search libs...

  <span class="fn">libc.so.6</span>:
    + DEFINE <span class="tag-def">__libc_start_main</span> (dynamic) → resolves ✓

<span class="cm">AArch64 note: all instructions fixed 32-bit width — no RVC-style relaxation</span>

<span class="cm">Pass 2: All references resolved</span>
  <span class="green">✓</span> main              → test.o:.text+0x0
  <span class="green">✓</span> _start            → crt1.o:.text+0x0
  <span class="green">✓</span> __libc_start_main → libc.so.6 (PLT)`,

    sectionMerge: `<span class="cm">Linker script: .text at 0x400000 (AArch64 typical), page=4KB</span>

<span class="cm">── .text (SHF_ALLOC|SHF_EXECINSTR) ───────────────────────────</span>
<span class="ty">Input              VMA        Size   Content</span>
<span class="fn">crt1.o:.text</span>      <span class="nm">0x400000</span>   0x030  _start (AArch64 prologue)
<span class="fn">test.o:.text</span>      <span class="nm">0x400030</span>   0x008  main: mov w0,#7; ret (2 instrs × 4B)

<span class="cm">── .plt (AArch64 PLT stubs, ADRP+LDR+BR) ─────────────────────</span>
<span class="fn">__libc_start_main</span> <span class="nm">0x400040</span>   0x010  adrp x16,GOT; ldr x17,[x16,#N]; br x17

<span class="cm">── .got.plt (Global Offset Table) ────────────────────────────</span>
<span class="cm">  Entries filled by ld-linux-aarch64.so.1 at load time</span>

<span class="cm">── Final symbol addresses ─────────────────────────────────────</span>
<span class="fn">_start</span>              <span class="nm">0x400000</span>
<span class="fn">main</span>                <span class="nm">0x400030</span>`,

    elfLayout: `<span class="cm">── ELF Header (AArch64, ET_EXEC) ──────────────────────────────</span>
  Magic:        7f 45 4c 46  (<span class="st">\\x7fELF</span>)
  Class:        ELF64
  Data:         Little-endian
  Machine:      AArch64  (EM_AARCH64 = 183)
  Type:         ET_EXEC
  Entry:        <span class="nm">0x400000</span>  (<span class="fn">_start</span>)
  Flags:        0x0   <span class="cm">← no ISA extension flags (unlike RISC-V)</span>

<span class="cm">── Program Headers ─────────────────────────────────────────────</span>
<span class="ty">Type      VirtAddr   FileSiz  MemSiz  Flg</span>
PHDR      0x000040   0x01f8   0x01f8  R
INTERP    0x000238   0x001b   0x001b  R    <span class="cm">/lib/ld-linux-aarch64.so.1</span>
<span class="fn">LOAD</span>      <span class="nm">0x400000</span>   0x0060   0x0060  <span class="kw">R E</span> <span class="cm">← .text (4KB aligned)</span>
<span class="fn">LOAD</span>      <span class="nm">0x410000</span>   0x0200   0x0210  <span class="kw">RW</span>  <span class="cm">← .data + .bss</span>
DYNAMIC   0x410008   0x01c0   0x01c0  RW
GNU_STACK 0x000000   0x0000   0x0000  RW   <span class="cm">← NX stack</span>

<span class="cm">── Relocations applied (AArch64) ──────────────────────────────</span>
<span class="ty">Offset     Type                    Symbol              Addend</span>
0x400018   R_AARCH64_CALL26        __libc_start_main   0
<span class="cm">; BL instruction patched: encodes ±128MB signed offset in bits[25:0]</span>
0x400060   R_AARCH64_ADR_PREL_PG_HI21  .got.plt        0
0x400064   R_AARCH64_ADD_ABS_LO12_NC   .got.plt        0
<span class="cm">; ADRP+LDR pair: page-relative address of GOT entry</span>

<span class="cm">── Execution flow ──────────────────────────────────────────────</span>
  OS maps LOAD segments → ld-linux-aarch64.so.1 resolves libc
  Jumps to 0x400000 (_start) → BL __libc_start_main(main,argc,argv)
  main(): mov w0,#7; ret → x0=7 → exit(7) → svc #0 sys_exit`
  }
};
