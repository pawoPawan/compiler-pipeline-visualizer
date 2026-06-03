// ═══════════════════════════════════════════════════════════
// DATA: Optimization Passes & Target Overrides
// ═══════════════════════════════════════════════════════════
const OPTS = [
  {
    cat: "Scalar / Value", catKey: "scalar", catClass: "cat-scalar",
    items: [
      {
        name: "Constant Folding", flag: "-fconst-fold", level: "O1",
        desc: "Evaluates constant expressions at compile time. Any expression whose operands are all compile-time constants can be reduced to a single constant value.",
        before: `%mul = mul i32 2, 3\n%add = add i32 %mul, 10\nret i32 %add`,
        after:  `ret i32 16`
      },
      {
        name: "Constant Propagation / SCCP", flag: "-fsccp", level: "O2",
        desc: "Sparse Conditional Constant Propagation. Tracks which variables are provably constant and substitutes their values throughout the function, enabling further optimizations.",
        before: `%x = i32 5          ; known constant\n%y = add i32 %x, 3  ; %x known = 5\n%z = mul i32 %y, 2  ; %y known = 8\nret i32 %z`,
        after:  `ret i32 16          ; all propagated & folded`
      },
      {
        name: "Dead Code Elimination (DCE)", flag: "-fdce", level: "O1",
        desc: "Removes instructions whose results are never used. Works on the def-use graph: if a value has no uses, the instruction producing it is dead.",
        before: `%a = add i32 %x, 1  ; result unused\n%b = mul i32 %y, 2  ; result unused\nret i32 %z          ; only %z used`,
        after:  `ret i32 %z          ; dead computations removed`
      },
      {
        name: "Common Subexpression Elimination (CSE)", flag: "-fgcse", level: "O2",
        desc: "If the same expression is computed multiple times with the same operands and no intervening side effects, compute it once and reuse the result.",
        before: `%a = mul i32 %x, %y\nstore i32 %a, ...\n%b = mul i32 %x, %y  ; redundant\nstore i32 %b, ...`,
        after:  `%a = mul i32 %x, %y  ; computed once\nstore i32 %a, ...\nstore i32 %a, ...    ; reused`
      },
      {
        name: "Global Value Numbering (GVN)", flag: "-fgvn", level: "O2",
        desc: "Assigns a 'value number' to each expression — two expressions with the same value number always produce the same result. More powerful than local CSE because it works across basic blocks.",
        before: `; block1:\n%a = load i32* %p\n; block2:\n%b = load i32* %p   ; same ptr, no stores\n%c = add i32 %b, 1`,
        after:  `; block1:\n%a = load i32* %p\n; block2:\n; load eliminated by GVN\n%c = add i32 %a, 1`
      },
      {
        name: "Algebraic Simplifications", flag: "-finstcombine", level: "O1",
        desc: "Applies algebraic identities to simplify expressions: x+0=x, x*1=x, x*0=0, x-x=0, x/1=x, x>>0=x, x&x=x, x|x=x, ~~x=x, etc.",
        before: `%a = add i32 %x, 0  ; x + 0\n%b = mul i32 %y, 1  ; y * 1\n%c = sub i32 %z, %z ; z - z\n%d = mul i32 %w, 0  ; w * 0`,
        after:  `; %a → %x  (x + 0 = x)\n; %b → %y  (y * 1 = y)\n; %c → 0   (z - z = 0)\n; %d → 0   (w * 0 = 0)`
      },
      {
        name: "Strength Reduction", flag: "-fstrength-reduce", level: "O2",
        desc: "Replaces expensive operations with cheaper equivalents: multiplication by power-of-2 → shift, division by constant → multiply+shift, modulo power-of-2 → AND.",
        before: `%a = mul i32 %x, 8  ; expensive multiply\n%b = udiv i32 %y, 4 ; expensive divide\n%c = urem i32 %z, 8 ; expensive modulo`,
        after:  `%a = shl i32 %x, 3  ; x << 3  (×8)\n%b = lshr i32 %y, 2 ; y >> 2  (÷4)\n%c = and i32 %z, 7  ; z & 7   (%8)`
      },
      {
        name: "Memory-to-Register Promotion (mem2reg)", flag: "-mem2reg", level: "O1",
        desc: "Replaces alloca'd scalar variables that are only accessed by load/store with SSA registers. This is the most fundamental O1 pass — it's what makes all other optimizations effective.",
        before: `%a.addr = alloca i32\nstore i32 %arg, i32* %a.addr\n%0 = load i32, i32* %a.addr\n%1 = add i32 %0, 1`,
        after:  `; alloca eliminated\n; SSA register used directly\n%1 = add i32 %arg, 1`
      },
      {
        name: "Reassociation", flag: "-freassociate", level: "O1",
        desc: "Reorders operands of commutative/associative operations to expose constant folding and CSE opportunities. e.g., (x + 5) + 3 → x + (5 + 3) → x + 8.",
        before: `%a = add i32 %x, 5\n%b = add i32 %a, 3   ; (x+5)+3`,
        after:  `%b = add i32 %x, 8   ; x+(5+3)=x+8 → folded`
      },
      {
        name: "Bit-width Narrowing", flag: "-finstcombine", level: "O2",
        desc: "Reduces the width of integer operations when the upper bits are provably unused. A 64-bit add whose result is truncated to 32 bits can become a 32-bit add.",
        before: `%a = zext i32 %x to i64\n%b = zext i32 %y to i64\n%c = add i64 %a, %b\n%d = trunc i64 %c to i32`,
        after:  `%d = add i32 %x, %y  ; narrowed to 32-bit`
      }
    ]
  },
  {
    cat: "Control Flow", catKey: "cfg", catClass: "cat-scalar",
    items: [
      {
        name: "Branch Folding / Tail Merging", flag: "-fbranch-fold", level: "O2",
        desc: "If two branches lead to identical code, merge them. If a branch target is another unconditional branch, shortcut it. Eliminates redundant branches and empty basic blocks.",
        before: `br i1 %cond, label %T, label %F\nT:\n  br label %end\nF:\n  br label %end\nend:`,
        after:  `; if T and F are empty, cond branch removed\nbr label %end`
      },
      {
        name: "Loop-Invariant Code Motion (LICM)", flag: "-floop-optimize", level: "O2",
        desc: "Moves computations that produce the same result on every loop iteration (loop-invariant) outside the loop into the preheader. The computation still happens — just once instead of N times.",
        before: `loop:\n  %len = call i32 @strlen(%s)  ; same every iter\n  %i = phi i32 ...\n  ...\n  br i1 (%i < %len), loop, exit`,
        after:  `preheader:\n  %len = call i32 @strlen(%s)  ; hoisted!\nloop:\n  %i = phi i32 ...\n  ...\n  br i1 (%i < %len), loop, exit`
      },
      {
        name: "Induction Variable Simplification (IVS)", flag: "-findvars", level: "O2",
        desc: "Simplifies induction variables (variables that change by a constant amount each iteration). Eliminates redundant IVs and may replace multiplications with additions.",
        before: `loop:\n  %i = phi i32 [0, %entry], [%i.next, %loop]\n  %addr = mul i32 %i, 4    ; recomputed each iter\n  %p = getelementptr ..., %addr`,
        after:  `loop:\n  %p = phi ptr [%base, %entry], [%p.next, %loop]\n  %p.next = getelementptr %p, 4  ; just pointer bump`
      },
      {
        name: "Dead Branch Elimination", flag: "-fdce", level: "O1",
        desc: "Removes branches that are never taken because the condition is provably true or false at compile time. Works in tandem with constant propagation.",
        before: `%cond = icmp eq i32 1, 1  ; always true\nbr i1 %cond, label %T, label %F\nF:  ; dead block\n  ...`,
        after:  `br label %T              ; unconditional\n; F block removed entirely`
      },
      {
        name: "Switch Lowering / Jump Tables", flag: "-foptimize-sibling-calls", level: "O2",
        desc: "Dense integer switch statements are converted to jump tables (O(1) dispatch) rather than chains of comparisons (O(n)). Sparse switches may become binary search trees.",
        before: `switch i32 %x, label %def [\n  i32 0, label %c0\n  i32 1, label %c1\n  i32 2, label %c2\n  i32 3, label %c3\n]  ; 4 comparisons`,
        after:  `; Jump table: %jt[4] = {c0,c1,c2,c3}\n%idx = zext i32 %x to i64\n%ptr = getelementptr %jt, %idx\n%dst = load ptr, ptr %ptr\nbr %dst               ; O(1) dispatch`
      },
      {
        name: "Tail Call Optimization (TCO)", flag: "-foptimize-sibling-calls", level: "O2",
        desc: "A recursive call in tail position (last thing the function does) can reuse the current stack frame instead of allocating a new one. Enables O(1) stack for tail-recursive algorithms.",
        before: `define i32 @fact(i32 %n, i32 %acc) {\n  %cond = icmp eq i32 %n, 0\n  br i1 %cond, %base, %rec\nrec:\n  %n1 = sub i32 %n, 1\n  %acc1 = mul i32 %n, %acc\n  %res = call i32 @fact(%n1, %acc1)  ; tail call!\n  ret i32 %res\n}`,
        after:  `define i32 @fact(i32 %n, i32 %acc) {\nloop:   ; tail call → loop\n  %cond = icmp eq i32 %n, 0\n  br i1 %cond, %base, %rec\nrec:\n  %n1 = sub i32 %n, 1\n  %acc1 = mul i32 %n, %acc\n  ; musttail → jmp instead of call\n  br label %loop  ; O(1) stack!`
      }
    ]
  },
  {
    cat: "Loop Optimizations", catKey: "loop", catClass: "cat-loop",
    items: [
      {
        name: "Loop Unrolling", flag: "-funroll-loops", level: "O3",
        desc: "Replicates the loop body N times per iteration, reducing loop overhead (branch + counter update) and exposing instruction-level parallelism to the CPU pipeline.",
        before: `for i = 0 to N:\n  a[i] = b[i] + c[i]  ; 1 add per iter\n  ; + branch + increment overhead`,
        after:  `for i = 0 to N step 4:  ; 4x unrolled\n  a[i+0] = b[i+0] + c[i+0]\n  a[i+1] = b[i+1] + c[i+1]\n  a[i+2] = b[i+2] + c[i+2]\n  a[i+3] = b[i+3] + c[i+3]\n  ; 4 adds, 1 branch (75% fewer branches)`
      },
      {
        name: "Auto-Vectorization (SIMD)", flag: "-ftree-vectorize", level: "O2",
        desc: "Transforms scalar loops operating on one element at a time into SIMD loops that process multiple elements simultaneously using CPU vector instructions (SSE/AVX/NEON).",
        before: `for i = 0 to N:\n  c[i] = a[i] + b[i]  ; scalar: 1 add/cycle`,
        after:  `; AVX2: process 8 floats per instruction\nfor i = 0 to N step 8:\n  ymm0 = load 8 floats from a[i]\n  ymm1 = load 8 floats from b[i]\n  ymm2 = vaddps ymm0, ymm1    ; 8 adds!\n  store ymm2 to c[i]\n; 8× throughput improvement`
      },
      {
        name: "Loop Fusion", flag: "-floop-nest-optimize", level: "O3",
        desc: "Combines two adjacent loops with the same trip count into one. Improves cache behavior (data loaded for loop 1 is still hot for loop 2) and reduces loop overhead.",
        before: `for i = 0 to N: a[i] = b[i] + 1   ; loop 1\nfor i = 0 to N: c[i] = a[i] * 2   ; loop 2`,
        after:  `for i = 0 to N:        ; fused loop\n  a[i] = b[i] + 1      ; a[i] stays hot\n  c[i] = a[i] * 2      ; reuses a[i] from L1`
      },
      {
        name: "Loop Fission / Distribution", flag: "-floop-nest-optimize", level: "O3",
        desc: "Splits a loop with multiple independent operations into multiple loops, each simpler. Can improve vectorizability or enable more targeted loop transformations.",
        before: `for i = 0 to N:\n  a[i] = f(i)           ; complex op\n  b[i] = a[i-1] + 1    ; uses prev iter → prevents SIMD`,
        after:  `for i = 0 to N: a[i] = f(i)          ; vectorizable!\nfor i = 0 to N: b[i] = a[i-1] + 1   ; separate`
      },
      {
        name: "Loop Interchange", flag: "-floop-interchange", level: "O3",
        desc: "Swaps the order of nested loop indices to improve memory access patterns. Row-major access (inner loop over columns) is cache-friendly; column-major is not.",
        before: `for j = 0 to N:          ; outer\n  for i = 0 to M:        ; inner\n    sum += A[i][j]  ; column-major: CACHE MISS every step`,
        after:  `for i = 0 to M:          ; swapped\n  for j = 0 to N:\n    sum += A[i][j]  ; row-major: cache-friendly`
      },
      {
        name: "Loop Tiling / Blocking", flag: "-floop-block", level: "O3",
        desc: "Divides the iteration space into tiles that fit in cache. Critical for matrix operations — keeps a working set hot in L1/L2 cache instead of thrashing with full-stride access.",
        before: `for i = 0 to N:\n  for j = 0 to N:\n    for k = 0 to N:\n      C[i][j] += A[i][k] * B[k][j]  ; B has poor locality`,
        after:  `for i = 0 to N step T:   ; T = tile size (e.g., 32)\n  for j = 0 to N step T:\n    for k = 0 to N step T:\n      for ii,jj,kk in tile:\n        C[ii][jj] += A[ii][kk]*B[kk][jj]\n; keeps tile of B in L1 cache`
      },
      {
        name: "Loop Peeling", flag: "-funroll-loops", level: "O2",
        desc: "Peels off the first (or last) few iterations of a loop to eliminate special-case checks. Enables alignment, removes boundary conditions from the hot path.",
        before: `for i = 0 to N:\n  if (i == 0) init()    ; special case every iter\n  process(a[i])`,
        after:  `init()                 ; peeled iteration 0\nfor i = 1 to N:\n  process(a[i])         ; no branch in hot loop`
      }
    ]
  },
  {
    cat: "Memory & Alias Analysis", catKey: "memory", catClass: "cat-memory",
    items: [
      {
        name: "Alias Analysis (AA)", flag: "-fno-strict-aliasing", level: "O2",
        desc: "Determines whether two pointers can point to the same memory. Without AA, the compiler must assume any store can affect any load. With precise AA, loads can be cached across stores to unrelated memory.",
        before: `store i32 1, ptr %p\n%v = load i32, ptr %q   ; can %q alias %p? unknown\n; must re-load — may have changed`,
        after:  `; AA proves %p and %q point to different objects\nstore i32 1, ptr %p\n; load from %q can be cached/eliminated\n; if %q was already loaded`
      },
      {
        name: "Load/Store Elimination", flag: "-fgvn", level: "O2",
        desc: "If a memory location is loaded, stored, then loaded again with no intervening writes, the second load can be replaced with the previously loaded value.",
        before: `%a = load i32, ptr %p\nstore i32 5, ptr %q    ; different location\n%b = load i32, ptr %p  ; redundant if p≠q`,
        after:  `%a = load i32, ptr %p\nstore i32 5, ptr %q\n; %b replaced with %a (AA proves p≠q)`
      },
      {
        name: "Dead Store Elimination (DSE)", flag: "-fdse", level: "O2",
        desc: "Removes stores whose written value is never read before being overwritten or the memory is freed. Eliminates redundant initialization and double-stores.",
        before: `store i32 0, ptr %x  ; never read before...\nstore i32 42, ptr %x ; ...this overwrites it\n%v = load i32, ptr %x`,
        after:  `; first store eliminated (dead)\nstore i32 42, ptr %x\n%v = load i32, ptr %x`
      },
      {
        name: "Escape Analysis", flag: "-fescapes", level: "O2",
        desc: "Determines if a heap allocation can escape the current function. If not, it can be stack-allocated (avoiding malloc overhead), or eliminated entirely if unused.",
        before: `%p = call ptr @malloc(4)  ; heap allocation\nstore i32 42, ptr %p\n%v = load i32, ptr %p\ncall @free(ptr %p)\nret i32 %v`,
        after:  `; malloc/free eliminated — doesn't escape\n; %p replaced with stack alloca → then mem2reg\nret i32 42`
      },
      {
        name: "Stack-to-Register Allocation", flag: "-mem2reg", level: "O1",
        desc: "After mem2reg promotes allocas to registers, the register allocator maps virtual registers to physical ones, minimizing spills. Variables that fit in registers never touch memory.",
        before: `; Stack-based (-O0) — see target-specific view below`,
        after:  `; Register-based (-O2) — see target-specific view below`,
        optId: "stack-to-reg"
      }
    ]
  },
  {
    cat: "Inlining & IPA", catKey: "ipo", catClass: "cat-ipo",
    items: [
      {
        name: "Function Inlining", flag: "-finline-functions", level: "O2",
        desc: "Replaces a function call with a copy of the callee's body. Eliminates call overhead and exposes the callee's code to the caller's optimization context, enabling further passes.",
        before: `; In @main:\n%r = call i32 @add(i32 3, i32 4)\nret i32 %r\n\n; @add:\ndefine i32 @add(i32 %a, i32 %b) {\n  ret i32 (add nsw i32 %a, %b)\n}`,
        after:  `; @add body substituted inline:\n; %a=3, %b=4 → add nsw i32 3, 4 → folded to 7\nret i32 7\n; @add may be deleted (no other callers)`
      },
      {
        name: "Devirtualization", flag: "-fdevirtualize", level: "O2",
        desc: "When a virtual function call's target can be proven at compile time (e.g., the object's type is known), replace the indirect call through the vtable with a direct call — then potentially inline it.",
        before: `; C++: obj->method()  — indirect via vtable\n%vptr = load ptr, ptr %obj\n%fn = load ptr, ptr %vptr\ncall ptr %fn(%obj)    ; indirect — can't inline`,
        after:  `; Type analysis proves obj is always Foo\ncall void @Foo::method(%obj)  ; direct call\n; Now inlinable!`
      },
      {
        name: "Interprocedural Constant Propagation", flag: "-fipa-cp", level: "O3",
        desc: "Propagates constant arguments across function call boundaries. If a function is always called with the same constant argument, creates a specialized clone with the constant baked in.",
        before: `call @process(ptr %data, i32 0)  ; flags=0 always\ncall @process(ptr %data2, i32 0) ; flags=0 always\n; @process has big switch on flags`,
        after:  `; Clone created: @process.flags0 with flags=0\n; Switch folded away in clone\ncall @process.flags0(ptr %data)  ; streamlined`
      },
      {
        name: "Link-Time Optimization (LTO)", flag: "-flto", level: "manual",
        desc: "Performs whole-program optimization across translation units. The linker feeds all IR to a final optimization pass that can inline across .c file boundaries, see all call sites, and eliminate unused exports.",
        before: `; file1.c:\nextern int helper(int);\nint foo(int x) { return helper(x); }\n\n; file2.c (compiled separately):\nint helper(int n) { return n * 2; }\n; Normally: call across .o boundary — no inlining`,
        after:  `; With LTO: whole-program IR available\nint foo(int x) { return x * 2; }  ; helper inlined\n; helper() may be deleted entirely`
      },
      {
        name: "Profile-Guided Optimization (PGO)", flag: "-fprofile-use", level: "manual",
        desc: "Uses runtime execution profiles to guide optimization decisions: which branches are hot, which functions are called frequently, what are typical loop trip counts. Hot code gets more aggressive optimization; cold code gets size optimization.",
        before: `if (rarely_true_condition) {   ; hot path wasted\n  do_common_case();\n} else {\n  do_rare_case();              ; actually rare\n}`,
        after:  `; PGO reorders based on profile data\nif (!rarely_true_condition) {  ; likely() branch first\n  do_rare_case();\n} else {\n  do_common_case();              ; hot path is fall-through\n}\n; Hot functions get more inlining budget`
      },
      {
        name: "Dead Function Elimination", flag: "-ffunction-sections + --gc-sections", level: "manual",
        desc: "Removes functions that are never called in the final program. Each function in its own section (-ffunction-sections), then the linker garbage-collects unreferenced sections.",
        before: `; Compiled library with 50 utility functions\n; Program uses only 3 of them\n; Without DCE: all 50 in final binary`,
        after:  `; With -ffunction-sections -Wl,--gc-sections:\n; Only the 3 used functions remain\n; Significant size reduction for large libraries`
      }
    ]
  },
  {
    cat: "Machine-Level / Backend", catKey: "machine", catClass: "cat-machine",
    items: [
      {
        name: "Instruction Scheduling", flag: "-fschedule-insns", level: "O2",
        desc: "Reorders instructions to minimize pipeline stalls caused by data hazards (waiting for a result to be ready) and structural hazards (functional unit busy). Critical on in-order CPUs like RISC-V embedded cores.",
        before: `lw   t0, 0(a0)    ; load (3-5 cycle latency)\nadd  t1, t0, 1   ; immediately uses t0 → STALL\nadd  t2, t0, 2   ; also stalls`,
        after:  `lw   t0, 0(a0)    ; load issued\nadd  t3, a1, a2  ; independent work fills latency\nadd  t4, a3, a4  ; more independent work\nadd  t1, t0, 1   ; t0 ready now — no stall!\nadd  t2, t0, 2   ; no stall`,
        optId: "insn-sched"
      },
      {
        name: "Register Allocation (RegAlloc)", flag: "-regalloc", level: "O1",
        desc: "Maps unlimited virtual registers to a limited set of physical registers. When more virtuals are live than physical registers exist, some must be 'spilled' to the stack. Good regalloc minimizes spills.",
        before: `; Many virtual registers:\n%v1, %v2, %v3 ... %v100 = ...\n; Physregs: 16 (x86-64) / 32 (RISC-V) / 31 (AArch64)\n; Excess virtuals spill to stack`,
        after:  `; Linear scan or graph-coloring assigns physregs\n; Spill slots allocated for overflow\n; Short live ranges → more reuse\n; Phi nodes → parallel copies → coalescing`
      },
      {
        name: "Peephole Optimizations", flag: "-fpeephole2", level: "O2",
        desc: "Local pattern matching on small windows of machine instructions. Replaces inefficient patterns with shorter/faster equivalents.",
        before: `placeholder`,
        after:  `placeholder`,
        optId: "peephole"
      },
      {
        name: "SIMD Vectorization (Backend)", flag: "-msse4.2/-mavx2/RVV", level: "O2",
        desc: "The backend emits SIMD instructions for vectorized loops. x86: SSE/AVX2/AVX-512. RISC-V: RVV (scalable vectors, LMUL). AArch64: NEON/SVE.",
        before: `placeholder`,
        after:  `placeholder`,
        optId: "simd-backend"
      },
      {
        name: "Prologue/Epilogue Elimination", flag: "-fomit-frame-pointer", level: "O1",
        desc: "Leaf functions (no calls, no locals) skip frame pointer setup/teardown entirely — saves 2–4 instructions and frees a callee-save register.",
        before: `placeholder`,
        after:  `placeholder`,
        optId: "prologue-elim"
      },
      {
        name: "Code Layout / Basic Block Reordering", flag: "-freorder-blocks", level: "O2",
        desc: "Rearranges basic blocks so that the hot path (most frequently executed code) has no taken branches. Taken branches are slower and cause icache misses. Hot code should flow fall-through.",
        before: `entry:\n  br i1 %cond, label %hot, label %cold\nhot:   ; frequently executed — but requires taken branch\n  ...\ncold:  ; rarely executed`,
        after:  `entry:\n  br i1 %not_cond, label %cold, label %hot\nhot:   ; fall-through — fast path, no branch taken\n  ...\ncold:  ; taken only when rare`
      }
    ]
  },

  {
    cat: "Size & Code Density", catKey: "size", catClass: "cat-Os",
    items: [
      {
        name: "Function Outlining (-Oz)", flag: "-moutline", level: "Os",
        desc: "The opposite of inlining. Finds repeated instruction sequences across functions, extracts them into a shared helper function, and replaces each occurrence with a call. Trades speed for code size — critical for ROM-constrained embedded systems.",
        before: `; Same 5-instruction sequence appears in 10 functions:
define void @task_a() {
  store i32 0, ptr @reg_ctrl   ; reset control reg
  store i32 1, ptr @reg_en     ; enable
  call void @wait_ready()
  ...                           ; 10 copies = 50 instrs
}`,
        after:  `; Outliner extracts common sequence → shared stub:
define void @OUTLINED_0() {
  store i32 0, ptr @reg_ctrl
  store i32 1, ptr @reg_en
  call void @wait_ready()
  ret
}
; Each call site becomes 1 instruction:
define void @task_a() { call void @OUTLINED_0(); ... }
; 10 copies x 5 instrs → 10 calls + 1 stub = 15 instrs`
      },
      {
        name: "Identical Code Folding (ICF / MergeFunc)", flag: "-fmerge-functions", level: "Os",
        desc: "Merges functions with identical bodies into one. Common in C++ with many template instantiations, or C with similar state-machine handlers. Linker-level ICF (--icf=safe) does the same at link time.",
        before: `; Two functions with identical bodies:
define i32 @handler_uart() { ret i32 @poll_status(UART_BASE) }
define i32 @handler_spi()  { ret i32 @poll_status(SPI_BASE) }
; ... 8 more identical-shaped handlers`,
        after:  `; Only one copy kept, others become aliases:
define i32 @handler_uart() { ret i32 @poll_status(UART_BASE) }
@handler_spi = alias i32(), ptr @handler_uart
; Linker --icf=all can go further: merge if same binary output`
      },
      {
        name: "Dead Argument Elimination (DAE)", flag: "-deadargelim", level: "O2",
        desc: "Removes function parameters that are never used by any call site. Reduces stack frame size and register pressure — especially valuable when a general-purpose function is called with a constant flag argument that's never actually needed.",
        before: `; 'flags' is always passed as 0 and never read:
define i32 @read_sensor(ptr %buf, i32 %flags) {
  ; %flags never used inside the function
  %v = load i32, ptr @SENSOR_REG
  store i32 %v, ptr %buf
  ret i32 %v
}`,
        after:  `; Parameter eliminated — smaller frame, faster call:
define i32 @read_sensor(ptr %buf) {
  %v = load i32, ptr @SENSOR_REG
  store i32 %v, ptr %buf
  ret i32 %v
}`
      },
      {
        name: "Global Dead Code Elimination", flag: "--gc-sections / -ffunction-sections", level: "manual",
        desc: "Places each function and global in its own ELF section (-ffunction-sections, -fdata-sections), then the linker removes unreferenced sections (--gc-sections). Critical for embedded — strips unused library code from the final binary.",
        before: `; libfoo.a contains 200 functions.
; Your program calls only 3 of them.
; Without gc-sections: all 200 in final binary.
; Typical result: 50-200 KB wasted flash.`,
        after:  `; With -ffunction-sections + --gc-sections:
; Only the 3 called functions remain.
; Each function gets its own .text.funcname section.
; Linker marks unreferenced sections → strips them.
; Can reduce embedded firmware by 30-60%.`
      },
      {
        name: "String Literal Merging / Deduplication", flag: "-fmerge-constants", level: "O1",
        desc: "Identical string and float constants across the entire module are merged into a single copy in .rodata. On embedded systems with tight flash, dozens of identical error strings or format strings waste significant space.",
        before: `; Three functions each define the same string:
@.str1 = private constant [6 x i8] c"ERROR\\00"  ; in foo.c
@.str2 = private constant [6 x i8] c"ERROR\\00"  ; in bar.c
@.str3 = private constant [6 x i8] c"ERROR\\00"  ; in baz.c
; 3 copies in .rodata`,
        after:  `; Linker/compiler merges to one copy:
@.str = private constant [6 x i8] c"ERROR\\00"
; foo.c, bar.c, baz.c all reference same address
; Saves N-1 copies × string length in flash`
      },
      {
        name: "Partial Inlining", flag: "-fpartial-inlining", level: "O2",
        desc: "Inlines only the frequently-executed entry region of a function rather than the whole body. Useful when a function has a hot early-exit path (e.g., a null-check that almost always returns) followed by a complex cold body.",
        before: `define i32 @process(ptr %p) {
  ; Hot path: null check (almost always taken)
  %null = icmp eq ptr %p, null
  br i1 %null, label %early_ret, label %slow_path
early_ret:
  ret i32 -1     ; ← this region inlined
slow_path:
  ; 200-instruction complex body — not inlined
  ...
}`,
        after:  `; At call site: null check inlined, slow path still a call:
  %null = icmp eq ptr %arg, null
  br i1 %null, label %ret_m1, label %call_slow
ret_m1:
  ret i32 -1         ; zero overhead for hot case
call_slow:
  %r = call i32 @process.slow_path(%arg)  ; cold path`
      }
    ]
  },
  {
    cat: "Embedded & Real-Time", catKey: "embedded", catClass: "cat-ipo",
    items: [
      {
        name: "Volatile Access Preservation", flag: "-fno-optimize-sibling-calls (volatile)", level: "O1",
        desc: "Memory-mapped I/O registers must be accessed with volatile. The compiler is forbidden from reordering, eliminating, or coalescing volatile reads/writes — each access must happen in program order, exactly as written. Critical for hardware registers where every read/write has a side effect.",
        before: `/* Hardware UART transmit — each write triggers hardware */
volatile uint32_t *UART_TX = (uint32_t*)0x40004400;
*UART_TX = 'H';   /* must NOT be eliminated */
*UART_TX = 'i';   /* must NOT be merged with previous */
uint32_t status = *UART_TX;  /* must NOT be cached */`,
        after:  `; Compiler emits one store per volatile write — no merging:
store volatile i32 72,  ptr @UART_TX   ; 'H'
store volatile i32 105, ptr @UART_TX   ; 'i'
; Status read: load volatile (never cached in register)
%s = load volatile i32, ptr @UART_TX`
      },
      {
        name: "Interrupt Handler Stack Minimization", flag: "-mno-save-restore / -fomit-frame-pointer", level: "Os",
        desc: "Interrupt Service Routines (ISRs) run on the main stack and must save/restore all modified registers. Minimizing the ISR's stack frame and register usage reduces worst-case stack depth and interrupt latency — critical for real-time systems.",
        before: `; ISR saves 8 registers: high stack pressure
isr_handler:
  push {r4-r11, lr}   ; AArch32: 9 words saved
  sub  sp, sp, #32    ; local frame
  ; ... body uses r4-r11 ...
  add  sp, sp, #32
  pop  {r4-r11, pc}   ; 9 words restored`,
        after:  `; Optimized ISR: only saves what's actually used
isr_handler:
  push {r4, r5, lr}   ; only r4,r5 actually needed
  ; ... body uses only r4, r5 ...
  pop  {r4, r5, pc}   ; 3 words: lower latency`
      },
      {
        name: "Bitfield Packing Optimization", flag: "-fpack-struct", level: "Os",
        desc: "Aggressive packing of struct bitfields to minimize memory footprint. On embedded systems, device registers are often expressed as bitfield structs — proper packing ensures the struct maps 1:1 to the hardware layout without padding holes.",
        before: `struct DeviceCtrl {
  uint8_t  enable : 1;   /* bit 0 */
  uint8_t  mode   : 2;   /* bits 1-2 */
  uint32_t addr   : 20;  /* bits 3-22 */
  uint8_t  irq_en : 1;   /* bit 23 */
};
/* Without packing: compiler may insert padding → 8 bytes */`,
        after:  `/* With __attribute__((packed)) / -fpack-struct:
   Laid out in exactly 3 bytes (24 bits), no gaps.
   Maps directly to hardware register.
   Access generated as: load u32, mask, shift */
/* RISC-V: ANDI, SRLI instructions for field extraction */`
      },
      {
        name: "Stack Usage Analysis & Reduction", flag: "-fstack-usage / -Wstack-usage=N", level: "manual",
        desc: "Generates per-function stack usage reports (.su files) so you can verify worst-case stack depth at compile time. Combined with -Wstack-usage=N to warn when any function exceeds N bytes. Essential for embedded systems without memory protection.",
        before: `/* Compiler generates foo.su: */
main.c:42:5:foo  128  static    /* foo uses 128 bytes */
main.c:67:5:bar  512  dynamic   /* bar uses dynamic alloca — danger! */
main.c:89:5:isr  64   static    /* ISR: 64 bytes */
/* Total worst-case stack: need to sum all call chains */`,
        after:  `/* With -Wstack-usage=256, compiler warns:
   warning: stack usage of 'bar' is 512 bytes [-Wstack-usage=]
   Action: replace alloca with static buffer, or split function */
/* Tool: call-stack depth analyzer (e.g., avstack, gcc2minstack)
   can compute worst-case stack depth across call graph */`
      },
      {
        name: "RISC-V Zba/Zbb Bit Manipulation", flag: "-march=rv64gc_zba_zbb", level: "O2",
        desc: "RISC-V Zba adds address-generation instructions (sh1add, sh2add, sh3add) eliminating shift+add pairs for array indexing. Zbb adds bit-counting (clz, ctz, popcount), byte-reverse, min/max, and sign-extension — replacing multi-instruction sequences with single instructions.",
        before: `; Array index: base + i*4  (without Zba)
slli  t0, a1, 2     ; t0 = i << 2  (i*4)
add   a0, a0, t0    ; base + i*4

; Count leading zeros (without Zbb, 5+ instrs)
; popcount without Zbb: 8+ instructions`,
        after:  `; With Zba: sh2add replaces slli+add
sh2add a0, a1, a0   ; a0 = base + (i<<2)  — 1 instruction!

; With Zbb: single instruction
clz  t0, a0         ; count leading zeros
ctz  t0, a0         ; count trailing zeros
cpop t0, a0         ; popcount (set bit count)
rev8 t0, a0         ; byte-reverse (for endian swap)`
      },
      {
        name: "RVV (RISC-V Vector) Auto-Vectorization", flag: "-march=rv64gcv -mrvv-vector-bits=256", level: "O2",
        desc: "RISC-V Vector extension (RVV) uses scalable vectors — the hardware VLEN is discovered at runtime. The vsetvli instruction sets the vector length per loop iteration. Unlike fixed-width SIMD, RVV code works correctly on any future hardware with larger vectors.",
        before: `/* Scalar memset — 1 byte per cycle */
void zero_buffer(uint8_t *buf, size_t n) {
  for (size_t i = 0; i < n; i++) buf[i] = 0;
}`,
        after:  `; RVV vectorized: processes VLEN/8 bytes per iteration
zero_rvv:
  vsetvli  t0, a1, e8, m8, ta, ma  ; set VL: 8-bit elem, LMUL=8
  vmv.v.i  v0, 0                    ; v0 = all zeros (VL elements)
loop:
  vse8.v   v0, (a0)                 ; store VL bytes at once
  add      a0, a0, t0               ; advance pointer
  sub      a1, a1, t0               ; remaining count
  bnez     a1, loop                 ; loop
  ; Throughput: VLEN/8 bytes/cycle (scales with hardware VLEN)`
      },
      {
        name: "Link-Time Whole-Program Size Opt (LTO+Os)", flag: "-flto -Os", level: "manual",
        desc: "Combining LTO with -Os enables cross-translation-unit size optimization: the linker sees the entire program IR and can inline tiny functions from other .c files to avoid call overhead, while also stripping unused code paths that are only dead when the whole program is visible.",
        before: `/* file1.c: inline candidate hidden from file2.c */
int get_mode() { return current_mode; }  /* 3 instructions */

/* file2.c: can't inline without LTO */
if (get_mode() == FAST) { ... }  /* forced function call */`,
        after:  `/* With LTO: get_mode() inlined at every call site */
; file2.c becomes:
  %m = load i32, ptr @current_mode  /* no call overhead */
  icmp eq i32 %m, FAST
/* AND: if get_mode() has no remaining callers → deleted entirely */`
      },
      {
        name: "Jump Threading", flag: "-fjump-threading", level: "O2",
        desc: "When a branch condition can be determined at compile time given the path that reaches it, the branch is 'threaded' — the predecessor block jumps directly to the correct target, bypassing the intermediate condition test. Eliminates redundant comparisons on hot paths.",
        before: `entry:
  %x = load i32, ptr %p
  %c1 = icmp eq i32 %x, 0
  br i1 %c1, %zero_path, %check2
check2:
  ; x is provably != 0 here, yet we check again:
  %c2 = icmp sgt i32 %x, 0   ; always true (x != 0 proven above)
  br i1 %c2, %pos_path, %neg_path`,
        after:  `entry:
  %x = load i32, ptr %p
  %c1 = icmp eq i32 %x, 0
  br i1 %c1, %zero_path, %check2
check2:
  ; Thread directly: x != 0 proven, skip c2 evaluation
  %c2 = icmp sgt i32 %x, 0   ; still needed (could be negative)
  ; But: if x was set to a positive constant earlier → eliminate`
      },
      {
        name: "Correlated Value Propagation", flag: "-fcorrelated-value-propagation", level: "O2",
        desc: "Propagates value range information through the CFG. If a value is checked to be non-null in a branch, code inside that branch can eliminate null checks on the same value. If an integer is compared to 100, subsequent range checks within [0,100] can be proven always-true.",
        before: `if (ptr != NULL) {
  /* Compiler still emits null check inside: */
  len = strlen(ptr);  /* strlen internally checks ptr != NULL */
  process(ptr, len);  /* process checks ptr != NULL again */
}`,
        after:  `if (ptr != NULL) {
  /* CVP proves ptr != NULL in this branch — checks eliminated */
  len = strlen_nocheck(ptr);   /* null check hoisted/eliminated */
  process_nocheck(ptr, len);   /* redundant checks removed */
}`
      }
    ]
  }
  ,
  {
    cat: "Fundamental Must-Haves", catKey: "fundamental", catClass: "cat-scalar",
    items: [
      {
        name: "SROA — Scalar Replacement of Aggregates", flag: "-sroa", level: "O1",
        desc: "Breaks up alloca'd struct/array variables into individual scalar allocas, then mem2reg promotes those to SSA registers. Without SROA, any struct on the stack blocks register allocation for all its fields. This is one of the first passes that runs at O1.",
        before: `; C: struct Point p = {x, y}; return p.x + p.y;
%p = alloca {i32, i32}           ; whole struct on stack
%px = getelementptr %p, 0, 0
%py = getelementptr %p, 0, 1
store i32 %x, ptr %px
store i32 %y, ptr %py
%vx = load i32, ptr %px          ; load field
%vy = load i32, ptr %py          ; load field
%sum = add i32 %vx, %vy`,
        after:  `; SROA splits struct → two scalar allocas → mem2reg:
; %p.x and %p.y become SSA registers directly
%sum = add i32 %x, %y           ; struct gone, regs only
; Zero memory traffic — fully register-allocated`
      },
      {
        name: "SimplifyCFG — Control Flow Graph Simplification", flag: "-simplifycfg", level: "O1",
        desc: "The most fundamental CFG cleanup pass. Merges blocks with single predecessors, removes unreachable blocks, eliminates empty blocks, converts conditional branches to unconditional where possible, and folds redundant switch cases. Runs after almost every other pass.",
        before: `; Redundant empty block created by earlier transforms:
entry:
  br label %empty            ; unconditional to empty block
empty:                        ; has one predecessor, one successor
  br label %real_work        ; just a passthrough
real_work:
  ...`,
        after:  `; SimplifyCFG merges empty into entry:
entry:
  ; empty block eliminated — direct fall-through
  ...   ; real_work instructions now here`
      },
      {
        name: "EarlyCSE — Early Common Subexpression Elimination", flag: "-early-cse", level: "O1",
        desc: "A fast, local CSE pass that runs early in the pipeline before full GVN. Uses a simple hash-based approach to find and eliminate redundant computations within a single basic block. Cheap to run, catches low-hanging fruit quickly.",
        before: `; Same expression computed twice in one block:
%a = mul i32 %x, %y
%b = add i32 %a, 1
%c = mul i32 %x, %y   ; identical to %a — redundant
%d = add i32 %c, 2`,
        after:  `; EarlyCSE reuses %a for the second mul:
%a = mul i32 %x, %y
%b = add i32 %a, 1
; %c eliminated — replaced with %a everywhere
%d = add i32 %a, 2`
      },
      {
        name: "ADCE — Aggressive Dead Code Elimination", flag: "-adce", level: "O2",
        desc: "More powerful than basic DCE. Marks as live only instructions that contribute to observable side effects (stores, calls, returns), then eliminates everything else — including entire basic blocks and branches that lead only to dead code. Removes unreachable code that basic DCE misses.",
        before: `; Block 'cold' is unreachable after SCCP, but basic DCE won't remove it:
cold_path:
  %r = call i32 @expensive()   ; appears to have side effects
  %s = add i32 %r, 1           ; dead use
  store i32 %s, ptr %dead_mem  ; dead store to unreachable block
  br label %exit`,
        after:  `; ADCE proves cold_path unreachable → entire block removed:
; @expensive() call eliminated (block never reached)
; All stores in cold_path gone
; Branches to cold_path converted to unreachable or removed`
      },
      {
        name: "BDCE — Bit-Tracking Dead Code Elimination", flag: "-bdce", level: "O2",
        desc: "Tracks which specific bits of each value are actually used by consumers. If only the low 8 bits of a 32-bit computation are ever read, the upper 24 bits of all operations producing it can be simplified or eliminated. Critical for bitfield-heavy embedded code and I/O register manipulation.",
        before: `; Only the low byte of %x is ever used (masked before use)
%shifted = lshr i32 %x, 16     ; upper bits computed
%ored    = or   i32 %shifted, 0xFF00  ; more bit ops
%masked  = and  i32 %ored, 0xFF       ; only low 8 bits survive`,
        after:  `; BDCE proves upper bits of %x never matter:
; %shifted and %ored simplified/eliminated
%masked = and i32 %x, 0xFF           ; direct mask — intermediate ops gone`
      },
      {
        name: "SLP Vectorizer — Superword Level Parallelism", flag: "-slp-vectorizer", level: "O2",
        desc: "Vectorizes straight-line code (no loops needed). Finds adjacent scalar operations on consecutive memory locations and combines them into a single SIMD instruction. Complements loop vectorization — handles cases like initializing struct fields or processing fixed-size arrays.",
        before: `; Four independent scalar stores to consecutive addresses:
store float %a, ptr @buf+0
store float %b, ptr @buf+4
store float %c, ptr @buf+8
store float %d, ptr @buf+12
; Four separate store instructions — 4 cycles`,
        after:  `; SLP packs into one 128-bit vector store:
%vec = insertelement <4 x float> undef, float %a, 0
%v2  = insertelement <4 x float> %vec,  float %b, 1
%v3  = insertelement <4 x float> %v2,   float %c, 2
%v4  = insertelement <4 x float> %v3,   float %d, 3
store <4 x float> %v4, ptr @buf   ; one store, one cycle`
      },
      {
        name: "If-Conversion / Predication (CMOV/CSEL)", flag: "-if-converter", level: "O2",
        desc: "Converts branches over simple code into conditional move instructions (CMOV on x86, CSEL on AArch64, conditional ops on RISC-V with Zicond). Eliminates branch misprediction stalls — critical for out-of-order CPUs and useful for in-order embedded cores where a branch costs 2-3 cycles.",
        before: `; Conditional branch — CPU must predict:
  %cond = icmp sgt i32 %a, %b
  br i1 %cond, label %true, label %false
true:
  %r = add i32 %x, 1    ; 50% chance branch mispredicts!
  br label %merge
false:
  %r2 = add i32 %x, 2
  br label %merge
merge:
  %res = phi i32 [%r, %true], [%r2, %false]`,
        after:  `; x86-64: zero branches — conditional move
  cmp  eax, ebx          ; set flags
  lea  ecx, [esi+1]      ; compute both paths
  lea  edx, [esi+2]
  cmovle ecx, edx        ; CMOV: pick result, no branch
  ; AArch64: CSEL x0, x1, x2, GT
  ; RISC-V Zicond: czero.eqz / czero.nez`
      },
      {
        name: "Copy Propagation", flag: "-instcombine (copy prop)", level: "O1",
        desc: "If %b = %a (a copy), replace all uses of %b with %a directly and delete the copy. In SSA, explicit copies are rare but arise from phi node lowering, calling convention setup, and register coalescing failure. Eliminating copies reduces register pressure and instruction count.",
        before: `; Copy introduced by lowering:
%b = add i32 %a, 0     ; effectively %b = %a (add 0 is copy)
%c = mul i32 %b, 4     ; uses %b
%d = add i32 %b, 1     ; uses %b`,
        after:  `; Copy propagated — %b eliminated:
; add i32 %a, 0 → algebraic simplification → %a
%c = mul i32 %a, 4     ; now uses %a directly
%d = add i32 %a, 1     ; all uses of %b replaced`
      },
      {
        name: "LoopSimplify + LoopRotate", flag: "-loop-simplify / -loop-rotate", level: "O1",
        desc: "LoopSimplify normalizes loop structure: ensures a single back-edge (preheader), a single exit block, and dedicated header. LoopRotate converts while-loops to do-while form — moves the condition to the bottom, enabling the back-edge to be a simple branch and improving code layout for loops that always execute at least once.",
        before: `; While loop: condition checked at top
loop:
  %cond = icmp slt i32 %i, %n
  br i1 %cond, label %body, label %exit
body:
  ...
  br label %loop   ; two branches per iteration`,
        after:  `; Rotated: condition at bottom (do-while form)
preheader:
  ; LoopSimplify adds this block
  br label %body         ; enter without checking (if trip count >= 1)
body:
  ...
  %cond = icmp slt i32 %i.next, %n
  br i1 %cond, label %body, label %exit  ; one branch at bottom`
      },
      {
        name: "IndVarSimplify — Induction Variable Canonicalization", flag: "-indvars", level: "O2",
        desc: "Rewrites loop induction variables into canonical form: a simple counter from 0 to trip-count. Replaces complex IV expressions (based on SCEV analysis) with simpler forms. Enables loop unrolling, vectorization, and trip-count optimization. Also replaces exit conditions with computed trip counts.",
        before: `; Loop with non-canonical IV and complex exit test:
loop:
  %p = phi ptr [%base, %pre], [%p.next, %loop]
  %end = getelementptr %base, i64 %n
  %done = icmp eq ptr %p, %end     ; pointer comparison exit
  ...
  %p.next = getelementptr %p, 1`,
        after:  `; Canonical form: integer IV from 0 to n
loop:
  %i = phi i64 [0, %pre], [%i.next, %loop]
  ; SCEV computes trip count = n → used by vectorizer
  %p = getelementptr %base, %i     ; pointer computed from IV
  %done = icmp eq i64 %i, %n       ; integer comparison
  %i.next = add i64 %i, 1`
      }
    ]
  },
  {
    cat: "Advanced Transforms", catKey: "advanced", catClass: "cat-loop",
    items: [
      {
        name: "Argument Promotion (ArgPromotion)", flag: "-argpromotion", level: "O2",
        desc: "If a function always receives a pointer to a scalar and only reads it (never takes its address or stores), the pass replaces the pointer argument with the scalar value directly. Reduces indirection, enables further constant propagation, and eliminates a memory load inside the callee.",
        before: `; Caller always passes pointer to local int:
define i32 @compute(ptr %p) {
  %v = load i32, ptr %p    ; load from pointer
  %r = mul i32 %v, 2
  ret i32 %r
}
call i32 @compute(ptr %local_var)  ; pass pointer`,
        after:  `; ArgPromotion: pass value directly
define i32 @compute(i32 %v) {     ; pointer → scalar
  %r = mul i32 %v, 2              ; no load needed
  ret i32 %r
}
%val = load i32, ptr %local_var
call i32 @compute(i32 %val)       ; value passed`
      },
      {
        name: "ConstraintElimination / Bounds Check Elimination", flag: "-constraint-elimination", level: "O2",
        desc: "Uses a constraint system to prove that range checks are always true or false. Critical for safety-critical embedded systems where bounds checks protect against buffer overflows, and for high-performance code where redundant checks in loops can be hoisted/eliminated.",
        before: `; Loop with redundant bounds check each iteration:
for i = 0 to n:
  if (i < 0 || i >= buf_len):  ; checked every iteration
    trap()
  buf[i] = value               ; safe access`,
        after:  `; ConstraintElimination proves: 0 <= i < n <= buf_len
; Check hoisted out of loop (or eliminated if n <= buf_len proven):
if (n > buf_len): trap()       ; single check before loop
for i = 0 to n:
  buf[i] = value               ; no per-iteration check`
      },
      {
        name: "Speculative Execution Hoisting", flag: "-speculative-execution", level: "O2",
        desc: "Hoists cheap, side-effect-free instructions from both branches of a conditional to before the branch. If the instructions are safe to execute regardless of which path is taken (no faults, no side effects), this reduces the critical path length and can eliminate branches.",
        before: `entry:
  br i1 %cond, label %true, label %false
true:
  %a = load i32, ptr %safe_ptr  ; safe on both paths
  br label %merge
false:
  %b = load i32, ptr %safe_ptr  ; same load
  br label %merge
merge:
  %r = phi i32 [%a, %true], [%b, %false]`,
        after:  `; Load hoisted before branch — phi eliminated:
entry:
  %r = load i32, ptr %safe_ptr  ; executed unconditionally
  br i1 %cond, label %merge, label %merge
; branch may be eliminated entirely if both paths identical`
      },
      {
        name: "MergedLoadStoreMotion", flag: "-mldst-motion", level: "O2",
        desc: "Hoists loads from both branches of a diamond-shaped CFG to before the branch, and sinks stores from after the join point. Reduces memory traffic and can eliminate redundant loads that appear in both branches.",
        before: `entry:
  br i1 %cond, label %left, label %right
left:
  %a = load i32, ptr %p   ; same load in both branches
  use(%a)
  br label %merge
right:
  %b = load i32, ptr %p   ; redundant
  use(%b)
  br label %merge`,
        after:  `entry:
  %v = load i32, ptr %p   ; hoisted — one load
  br i1 %cond, label %left, label %right
left:  use(%v); br label %merge
right: use(%v); br label %merge`
      },
      {
        name: "NaryReassociate / GEP Optimization", flag: "-nary-reassociate", level: "O2",
        desc: "Reassociates n-ary expressions (chains of adds/muls with more than 2 operands) to expose common subexpressions that binary reassociation misses. Also separates constant offsets from GEP instructions so they can be hoisted loop-invariant, critical for pointer-heavy embedded code with struct arrays.",
        before: `; GEP with induction variable and constant struct offset:
loop:
  %i = phi i64 ...
  ; Full GEP recomputed every iteration:
  %elem = getelementptr %struct_arr, %i, 0, 3   ; field 3
  %next = getelementptr %struct_arr, %i, 0, 4   ; field 4`,
        after:  `; Constant struct offsets separated and hoisted:
preheader:
  %base3 = getelementptr %struct_arr, 0, 0, 3   ; hoisted constant offset
  %base4 = getelementptr %struct_arr, 0, 0, 4
loop:
  %elem = getelementptr %base3, %i   ; only IV-dependent part in loop`
      },
      {
        name: "TypeBasedAliasAnalysis (TBAA)", flag: "-tbaa", level: "O1",
        desc: "Uses C type information to determine aliasing. In C, a float* and an int* cannot alias (strict aliasing rule). TBAA attaches type metadata to memory accesses and uses it to prove non-aliasing, enabling more aggressive load/store elimination across pointer dereferences of different types.",
        before: `; Without TBAA: compiler assumes *fptr and *iptr may alias:
store float 3.14, ptr %fptr
%v = load i32, ptr %iptr    ; compiler can't skip this load
; Must re-load because fptr might equal iptr`,
        after:  `; TBAA metadata: float != int (strict aliasing)
store float 3.14, ptr %fptr, !tbaa !float_tbaa
%v = load i32, ptr %iptr, !tbaa !int_tbaa
; TBAA proves float* and int* never alias in valid C
; %v can be cached from before the store — load eliminated`
      },
      {
        name: "MemorySSA — Memory Dependency Analysis", flag: "-memoryssa", level: "O2",
        desc: "Builds an SSA-like form for memory operations, giving each load a precise reaching-definition (which store last wrote to that location). Underpins LICM, DSE, and alias analysis pipelines. Without MemorySSA, passes must conservatively assume any store may affect any load.",
        before: `; Without MemorySSA: which store does this load see?
store i32 1, ptr %a       ; store A
store i32 2, ptr %b       ; store B (b != a proven by AA)
%v = load i32, ptr %a     ; unclear: is A or B the def?
; Conservative: assume B might alias A → re-load required`,
        after:  `; With MemorySSA: load has precise MemoryDef:
; MemoryDef(1) = store i32 1, ptr %a  ← this is the def
; MemoryDef(2) = store i32 2, ptr %b  ← irrelevant (b != a)
; Load's reaching def = MemoryDef(1) → value = 1 → cached`
      },
      {
        name: "GlobalsModRef — Global Variable Alias Analysis", flag: "-globals-aa", level: "O2",
        desc: "Analyzes which functions read/write which global variables. Lets the compiler prove that a function call doesn't modify a specific global, enabling loads from that global to be cached across calls. Essential when global variables are used as hardware registers or shared state in embedded firmware.",
        before: `; Does foo() modify @sensor_reg?
%v1 = load i32, ptr @sensor_reg
call void @foo()                  ; conservative: might modify anything
%v2 = load i32, ptr @sensor_reg   ; must re-load — @foo might've changed it`,
        after:  `; GlobalsModRef analyzes @foo → doesn't touch @sensor_reg
%v1 = load i32, ptr @sensor_reg
call void @foo()                  ; proven not to modify @sensor_reg
; v2 = v1 — load eliminated (v1 still valid after call)`
      },
      {
        name: "Partial Redundancy Elimination (PRE)", flag: "-gvn (subsumes PRE)", level: "O2",
        desc: "The most general form of redundancy elimination. An expression is partially redundant if it's redundant on some (but not all) paths. PRE inserts computations on the paths where it's missing, making it fully redundant, then eliminates it. Subsumes CSE and LICM as special cases.",
        before: `; Expression computed on one path but not the other:
if (cond):
  use(x * y)     ; x*y computed here
else:
  ...            ; x*y NOT computed here
merge:
  use(x * y)     ; x*y computed again — partially redundant`,
        after:  `; PRE: insert on missing path, then eliminate at merge:
if (cond):
  %r = mul %x, %y   ; computed as before
else:
  %r = mul %x, %y   ; inserted on this path (making fully redundant)
merge:
  ; phi [%r, then], [%r, else]
  use(%r)            ; one computation total regardless of path`
      }
    ]
  }
];


// ═══════════════════════════════════════════════════════════
// TARGET-SPECIFIC OPTIMIZATION EXAMPLES
// ═══════════════════════════════════════════════════════════

const TARGET_OPT_OVERRIDES = {
  'stack-to-reg': {
    x86: {
      before: `; Stack-based (-O0), x86-64 System V ABI:\npush   rbp\nmov    rbp, rsp\nmov    edi, -4(rbp)    ; spill arg a → stack\nmov    esi, -8(rbp)    ; spill arg b → stack\nmov    edx, -4(rbp)    ; reload a\nmov    eax, -8(rbp)    ; reload b\nadd    edx, eax        ; a + b → eax`,
      after:  `; Register-based (-O2), x86-64:\nlea    eax, [rdi+rsi]  ; LEA fuses add+mov, args stay in regs\nret                    ; no push/pop, no frame, no spills`,
    },
    riscv: {
      before: `; Stack-based (-O0), RISC-V LP64D ABI:\naddi   sp, sp, -32     ; allocate 32-byte frame\nsd     ra, 24(sp)      ; save return address\nsd     s0, 16(sp)      ; save frame pointer\naddi   s0, sp, 32      ; set frame pointer\nsw     a0, -20(s0)     ; spill arg a (a0) → stack\nsw     a1, -24(s0)     ; spill arg b (a1) → stack\nlw     a1, -20(s0)     ; reload a\nlw     a0, -24(s0)     ; reload b\naddw   a0, a1, a0      ; 32-bit add → a0\nld     ra, 24(sp)      ; restore ra\nld     s0, 16(sp)      ; restore fp\naddi   sp, sp, 32\nret`,
      after:  `; Register-based (-O2), RISC-V:\naddw   a0, a0, a1      ; args live in a0,a1 — direct add\nret                    ; no frame, no spills, 2 instructions`,
    },
    arm: {
      before: `; Stack-based (-O0), AArch64 AAPCS64:\nstp    x29, x30, [sp, #-16]!  ; push {fp, lr}\nmov    x29, sp                 ; frame pointer = sp\nstr    w0, [sp, #12]           ; spill arg a → stack\nstr    w1, [sp, #8]            ; spill arg b → stack\nldr    w1, [sp, #12]           ; reload a\nldr    w0, [sp, #8]            ; reload b\nadd    w0, w1, w0              ; a + b → w0\nldp    x29, x30, [sp], #16     ; pop {fp, lr}\nret`,
      after:  `; Register-based (-O2), AArch64:\nadd    w0, w0, w1      ; args in w0,w1 — direct add\nret                    ; lr unchanged, no frame, 2 instrs`,
    }
  },
  'insn-sched': {
    x86: {
      before: `; x86-64: load has ~5 cycle latency (L1 hit)\nmov    eax, [rdi]      ; load (5-cycle latency)\nadd    eax, 1          ; uses eax immediately → STALL 4 cycles\nadd    ecx, edx        ; also stalls waiting for scheduler`,
      after:  `; Scheduled: fill load latency with independent work\nmov    eax, [rdi]      ; load issued\nadd    ecx, edx        ; independent — fills 2 cycles\nimul   esi, esi, 3     ; independent — fills 2 more cycles\nadd    eax, 1          ; eax ready now — no stall!`,
    },
    riscv: {
      before: `; RISC-V in-order: lw has 3-5 cycle latency\nlw     t0, 0(a0)       ; load (3-5 cycles)\nadd    t1, t0, 1       ; immediately uses t0 → STALL\nadd    t2, t0, 2       ; also stalls`,
      after:  `; Scheduled: independent instrs fill load slots\nlw     t0, 0(a0)       ; load issued\nadd    t3, a1, a2      ; independent — cycle 2\nadd    t4, a3, a4      ; independent — cycle 3\nadd    t1, t0, 1       ; t0 ready — no stall!\nadd    t2, t0, 2       ; no stall`,
    },
    arm: {
      before: `; AArch64: ldr has 4-cycle latency (L1)\nldr    w0, [x1]        ; load (4 cycles)\nadd    w2, w0, #1      ; immediately uses w0 → STALL\nadd    w3, w0, #2      ; stalls`,
      after:  `; Scheduled for AArch64 pipeline\nldr    w0, [x1]        ; load issued\nadd    w4, w5, w6      ; independent — fill cycles\nmul    w7, w8, w9      ; independent — fill cycles\nadd    w2, w0, #1      ; w0 ready — no stall!\nadd    w3, w0, #2      ; no stall`,
    }
  },
  'peephole': {
    x86: {
      before: `; x86-64 inefficient patterns:\nmov    eax, eax        ; self-copy — useless\nmov    eax, 0          ; 5 bytes (B8 00 00 00 00)\nadd    eax, 1          ; 3 bytes (83 C0 01)\nmov    rbx, rax\nmov    rax, rbx        ; roundtrip — useless`,
      after:  `; After x86-64 peephole:\n; mov eax,eax → deleted (1 byte saved)\nxor    eax, eax        ; 2 bytes (31 C0), sets ZF too\ninc    eax             ; 2 bytes (FF C0) vs add's 3\n; roundtrip mov pair → deleted`,
    },
    riscv: {
      before: `; RISC-V inefficient patterns:\nmv     t0, t0          ; self-copy (addi t0,t0,0) — useless\nadd    t1, t1, zero    ; add with zero → mv\naddi   t2, zero, 0     ; load-immediate 0 → redundant\nxor    t3, t3, t3      ; t3 ^ t3 = 0 → use li`,
      after:  `; After RISC-V peephole:\n; mv t0, t0 → deleted (NOP)\n; add t1, t1, zero → deleted (mv is already NOP if same reg)\nli     t2, 0           ; explicit zero (assembler may emit c.li with RVC)\nli     t3, 0           ; cleaner than xor idiom`,
    },
    arm: {
      before: `; AArch64 inefficient patterns:\nmov    x0, x0          ; self-copy — useless\nmov    w1, #0          ; 4 bytes\nadd    w2, w2, #0      ; add 0 — useless\nand    w3, w3, w3      ; AND with self — useless`,
      after:  `; After AArch64 peephole:\n; mov x0,x0 → deleted\nstr    wzr, [sp]       ; wzr (zero register) avoids mov #0\n; add w2,w2,#0 → deleted\n; and w3,w3,w3 → deleted`,
    }
  },
  'simd-backend': {
    x86: {
      before: `; Scalar x86-64: 4 separate float adds\naddss  xmm0, xmm4      ; float add (1 element)\naddss  xmm1, xmm5\naddss  xmm2, xmm6\naddss  xmm3, xmm7      ; 4 cycles total`,
      after:  `; AVX2: 8 floats in one 256-bit instruction\nvaddps ymm0, ymm0, ymm1 ; 8 × float add in 1 cycle\n; AVX-512: 16 floats: vaddps zmm0, zmm0, zmm1\n; 8-16× throughput improvement over scalar`,
    },
    riscv: {
      before: `; Scalar RISC-V: element-by-element\nflw    ft0, 0(a0)      ; load float\nflw    ft1, 0(a1)\nfadd.s ft2, ft0, ft1   ; add\nfsw    ft2, 0(a2)\naddi   a0, a0, 4       ; pointer advance\naddi   a1, a1, 4       ; ... repeat N times`,
      after:  `; RVV (RISC-V Vector Extension):\nvsetvli t0, a3, e32, m4, ta, ma  ; set VL: 32-bit, LMUL=4\nvle32.v  v0, (a0)      ; vector load (VL elements)\nvle32.v  v4, (a1)      ; vector load\nvfadd.vv v8, v0, v4    ; vector float add (VL elems at once)\nvse32.v  v8, (a2)      ; vector store\n; scalable: VL adapts to hardware VLEN (128-512+ bits)`,
    },
    arm: {
      before: `; Scalar AArch64: element-by-element\nldr    s0, [x0]        ; load single float\nldr    s1, [x1]\nfadd   s2, s0, s1      ; single float add\nstr    s2, [x2]\nadd    x0, x0, #4      ; ... repeat N times`,
      after:  `; NEON: 4 floats in 128-bit register\nld1    {v0.4s}, [x0]   ; load 4 floats into v0\nld1    {v1.4s}, [x1]   ; load 4 floats into v1\nfadd   v2.4s, v0.4s, v1.4s  ; 4× float add\nst1    {v2.4s}, [x2]   ; store 4 floats\n; SVE (scalable): fadda z0.s, p0/m, z0.s, z1.s`,
    }
  },
  'prologue-elim': {
    x86: {
      before: `; x86-64 with frame pointer (-O0 leaf function):\npush   rbp              ; 1 byte — save caller's frame ptr\nmov    rbp, rsp         ; 3 bytes — set up frame ptr\nsub    rsp, 16          ; 4 bytes — align stack\n; ... function body ...\nmov    rsp, rbp\npop    rbp              ; restore\nret`,
      after:  `; x86-64 optimized leaf (-O2 -fomit-frame-pointer):\nmov    eax, 7           ; directly compute return value\nret                     ; rbp freed as general-purpose reg\n; 6 instructions saved; rbp now allocatable`,
    },
    riscv: {
      before: `; RISC-V with full frame (-O0):\naddi   sp, sp, -32      ; allocate frame\nsd     ra, 24(sp)       ; save return address (critical!)\nsd     s0, 16(sp)       ; save frame pointer\naddi   s0, sp, 32       ; set frame pointer\n; ... body ...\nld     ra, 24(sp)       ; restore ra\nld     s0, 16(sp)       ; restore s0\naddi   sp, sp, 32       ; deallocate\nret`,
      after:  `; RISC-V optimized leaf (-O2):\nli     a0, 7            ; return value\nret                     ; ra unchanged — just jump back\n; sd/ld ra eliminated: ra not modified by leaf\n; s0 not needed: no frame pointer required`,
    },
    arm: {
      before: `; AArch64 with frame (-O0):\nstp    x29, x30, [sp, #-16]!  ; push fp + lr\nmov    x29, sp                 ; frame pointer\n; ... body ...\nldp    x29, x30, [sp], #16     ; pop fp + lr\nret`,
      after:  `; AArch64 optimized leaf (-O2):\nmov    w0, #7           ; return value in w0\nret                     ; lr (x30) unchanged, just branch\n; stp/ldp eliminated: x29,x30 not modified\n; x29 freed as general-purpose register`,
    }
  }
};
