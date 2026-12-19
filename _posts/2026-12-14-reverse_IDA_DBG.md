---
layout: post
title: "逆向 -- IDA 与 DBG"
toc: true
date: 2026-12-19
categories: 分类名称
tags: [逆向工程]
---

## 操作环境

win 10 / 11 系统，Visual Studio 或 Visual Studio Code，IDA_Pro，x64dbg。

本文章环境：win 11 系统，Visual Studio 2022，IDA_Pro 9.4 美化版，x64dbg。

---

## 无命名基础

### 小端序

人类的书写顺序是从上到下，从左到右。机器也如此被定义，机器码也是从左到右依次执行。但是在书写数字时是从左到右高位到低位，这就出现了 “小端序” 这样一个叫法。比如我在修改 “怪怪水族馆(InsaniquariumDeluxe)” 的 userdata 时：

![屏幕截图 2026-12-16 190228](./../img/posts/ida_dbg/屏幕截图 2026-12-16 190228.png)

从 `0x03` 至 `0x06` 这就是一个申请 4 字节空间的整型数字。整个文件从左到右从上到下被机器读取使用。这就是小端序的作用。

*我发现有很多人只知道小端序和赋值类型声明但不知道具体原理，所以单拎出来提一嘴。*

---

### `start` 函数与 `main` 函数

**基础**：用户态从 CRT 启动代码入手，逐步追踪到用户编写的 `main` 函数。

首先用 VS 开启一个新项目：这里命名为 “0bu”。然后写入

```cpp
#include <stdio.h>

int main(void){
    puts("Hello, world!");
    return 0;
}
```

并 Release 状态下执行并生成 Release 版（更精简）的 EXE 文件。（在 `.\0bu\x64\Release\` 下）

扔入 dbg 调试：此时 dbg 会在系统断点停下，如果没有很强的反调试就直接按 F9 执行到程序入口处。该入口并非是 `main` 函数入口，按 G 切换图形界面。这里用 ida 看会更清晰一些。

扔入 ida 分析：它会直接显示 `main` 函数，在函数中搜索 `mainCRTStartup` 并跳转到这个函数。

```cpp
__int64 __fastcall mainCRTStartup(void *__formal)
{
  _security_init_cookie();	// 初始化安全 Cookie
  return _scrt_common_main_seh();	// CRT 初始化与启动流程
}
```

这个函数就是 start 程序入口。也就是 dbg 的第二个默认断点。很明显它们的逻辑极其相似。

|                                                              |                                                              |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| ![屏幕截图 2026-12-13 141925](./../img/posts/ida_dbg/屏幕截图 2026-12-13 141925.png) | ![屏幕截图 2026-12-13 141810](./../img/posts/ida_dbg/屏幕截图 2026-12-13 141810.png) |

`_security_init_cookie()` 是微软安全函数这里不做分析。进入 `_scrt_common_main_seh()` 看如何找到 main 函数，或者说如果在 `main` 函数前有反调试怎么办。

```cpp
__int64 __fastcall _scrt_common_main_seh()
{
  unsigned int is_nested; // ebx
  char v1; // si
  __int64 v3; // rcx
  _QWORD *dyn_tls_init_callback; // rax
  __int64 v5; // rcx
  void (__fastcall **dyn_tls_init_callback_1)(_QWORD, __int64); // rbx
  _tls_callback_type *dyn_tls_dtor_callback; // rax
  _tls_callback_type *dyn_tls_dtor_callback_1; // rbx
  char **initial_narrow_environment_0; // rdi
  char **argv; // rbx
  int *p_argc; // rax

  if ( !_scrt_initialize_crt(module_type: exe) )	// CRT 初始化
  {
    _scrt_fastfail(code: 7u);
    goto LABEL_19;
  }
  v1 = 0;
  LOBYTE(is_nested) = _scrt_acquire_startup_lock();	// 防止重复初始化
  if ( _scrt_current_native_startup_state == initializing )
  {
LABEL_19:
    _scrt_fastfail(code: 7u);
    goto LABEL_20;
  }
  if ( _scrt_current_native_startup_state != uninitialized )
  {
    v1 = 1;
  }
  else
  {
    _scrt_current_native_startup_state = initializing;
    if ( initterm_e_0(First: _xi_a, Last: _xi_z) != 0 )	// 全局初始化
      return 255;
    initterm_0(First: _xc_a, Last: _xc_z);	 // C++ 初始化
    _scrt_current_native_startup_state = initialized;
  }
  _scrt_release_startup_lock(is_nested);
  dyn_tls_init_callback = (_QWORD *)_scrt_get_dyn_tls_init_callback(a1: v3);
  dyn_tls_init_callback_1 = (void (__fastcall **)(_QWORD, __int64))dyn_tls_init_callback;
  if ( *dyn_tls_init_callback != 0 && _scrt_is_nonwritable_in_current_image(target: dyn_tls_init_callback) )
    (*dyn_tls_init_callback_1)(a1: 0, a2: 2);	// TLS 初始化
  dyn_tls_dtor_callback = (_tls_callback_type *)_scrt_get_dyn_tls_dtor_callback(a1: v5);
  dyn_tls_dtor_callback_1 = dyn_tls_dtor_callback;
  if ( *dyn_tls_dtor_callback != nullptr && _scrt_is_nonwritable_in_current_image(target: dyn_tls_dtor_callback) )
    register_thread_local_exe_atexit_callback_0(Callback: *dyn_tls_dtor_callback_1);
  initial_narrow_environment_0 = get_initial_narrow_environment_0();
  argv = *_p___argv_0();
  p_argc = _p___argc_0();
  is_nested = main(argc: *p_argc, (const char **)argv, envp: (const char **)initial_narrow_environment_0);	// main 及环境参数
  if ( !_scrt_is_managed_app() )
LABEL_20:
    exit_0(Code: is_nested);	// 程序退出
  if ( v1 == 0 )
    cexit_0();					// 程序退出
  _scrt_uninitialize_crt(is_terminating: true, from_exit: false);
  return is_nested;
}
```

`main` 函数通常跟着 2~3 个参数，或者函数内部直接调用 `puts` / `printf`。

汇编视图在 `mov     r8, rdi` （`main` 的第一个传入参数）这里下断点并步入 `main` 函数就会发现：传入了两个地址和一个 “1”。

| **指令**         | 对应 C 参数   | 里面存的到底是什么？                                         |
| ---------------- | ------------- | ------------------------------------------------------------ |
| `mov r8, rdi`    | `char** envp` | (第 3 参数) **指针（地址）**：指向**环境变量字符串数组**（例如 `"PATH=C:\Windows..."`）的内存首地址。 |
| `mov rdx, rbx`   | `char** argv` | (第 2 参数) **指针（地址）**：指向**命令行参数字符串数组**（第 0 项就是你这个 `.exe` 的路径字符串）的内存首地址。 |
| `mov ecx, [rax]` | `int argc`    | (第 1 参数) **普通整数（整型）**：表示命令行参数的个数。直接运行程序时，它的值就是 **`1`**（对应低 32 位寄存器 `ECX`）。 |

拿 Python 举例，我有配好的 Python 环境（系统环境变量和.py文件）然后我要运行

```
python [py文件]。
```

其系统环境变量就是 `char** envp`；`[py文件]` 的位置就是 `char** argv`；`argc` (`ECX`) = 2，`argv[0]` 是 `"python"`（或解释器路径），`argv[1]` 是 `"script.py"`。

---

### 简述 Release 生成和 DeBug 生成

进入下一个阶段。打开 VS，修改为以下代码并运行生成 Release 和 DeBug 两份的 EXE。

```cpp
#include <stdio.h>

__declspec(noinline)
int calculate(int a, int b, int c, int d, int e){
    int result = a + b;
    result = result * c;
    result = result - d;
    result = result + e;

    return result;
}

int main(void){
    int result = calculate(10, 20, 3, 5, 8);
    printf("%d\n", result);
    return 0;
}
```

首先看 Release 的汇编：

```asm
sub     rsp, 38h
call    ?calculate@@YAHHHHHH@Z ; calculate(int,int,int,int,int)
mov     edx, eax
ea     rcx, _Format    ; "%d\n"
call    printf
xor     eax, eax
add     rsp, 38h
retn
    main endp
mov     eax, 5Dh
retn
	?calculate@@YAHHHHHH@Z endp
```

没有乱七八糟的其他算法，直接体现的执行的机器码，包括混淆机器码。

然后再来看 DeBug 的汇编：

```asm
push    rbp
push    rdi
sub     rsp, 118h
lea     rbp, [rsp+30h]
lea     rcx, __478333DD_0bu@cpp ; JMC_flag
call    j___CheckForDebuggerJustMyCode
nop
mov     [rsp+120h+e], 8 ; e
mov     r9d, 5          ; d
mov     r8d, 3          ; c
mov     edx, 14h        ; b
mov     ecx, 0Ah        ; n10
call    j_?calculate@@YAHHHHHH@Z ; calculate(int,int,int,int,int)
mov     [rbp+0F0h+result], eax
mov     edx, [rbp+0F0h+result]
lea     rcx, Format     ; "%d\n"
call    j_printf
nop
xor     eax, eax
lea     rsp, [rbp+0E8h]
pop     rdi
pop     rbp
retn
    main endp
mov     [rsp-8+d], r9d
mov     [rsp-8+c], r8d
mov     [rsp-8+b], edx
mov     [rsp-8+a], ecx
push    rbp
push    rdi
sub     rsp, 108h
lea     rbp, [rsp+20h]
lea     rcx, __478333DD_0bu@cpp ; JMC_flag
call    j___CheckForDebuggerJustMyCode
nop
mov     eax, [rbp+0F0h+b]
mov     ecx, [rbp+0F0h+a]
add     ecx, eax
mov     eax, ecx
mov     [rbp+0F0h+result], eax
mov     eax, [rbp+0F0h+result]
imul    eax, [rbp+0F0h+c]
mov     [rbp+0F0h+result], eax
mov     eax, [rbp+0F0h+d]
mov     ecx, [rbp+0F0h+result]
sub     ecx, eax
mov     eax, ecx
mov     [rbp+0F0h+result], eax
mov     eax, [rbp+0F0h+e]
mov     ecx, [rbp+0F0h+result]
add     ecx, eax
mov     eax, ecx
mov     [rbp+0F0h+result], eax
mov     eax, [rbp+0F0h+result]
lea     rsp, [rbp+0E8h]
pop     rdi
pop     rbp
retn
    ?calculate@@YAHHHHHH@Z endp
```

这明显就是原 C++ 完整转汇编后的代码。

所以在理解代码方面后期会直接用 Release 生成的 EXE 文件。为了防止优化带来的便利，需要在 VS 右侧的**解决方案资源管理器**中右键点击**项目名称**，选择最下方的**属性 (Properties)**。并配置成如图所示。

![屏幕截图 2026-12-17 185858](./../img/posts/ida_dbg/屏幕截图 2026-12-17 185858.png)

---

## 实战

### L1 -- 无符号普通 PE

```cpp
#include <stdio.h>
#include <stdint.h>

const uint8_t target[8] = { 0x08, 0x20, 0x0E, 0x22, 0x0C, 0x0E, 0x25, 0x82 };

__declspec(noinline) int check_flag(const char* input) {
    size_t len = 0;
    while (input[len] != '\0' && len < 8) {
        len++;
    }
    if (len != 8) return 0;

    for (uint8_t i = 0; i < 8; i++) {
        uint8_t c = (uint8_t)input[i];
        c ^= 0x5A;
        c += i;
        if (c != target[i]) return 0;
    }
    return 1;
}

int main() {
    char buf[8];
    printf("Input: ");
    if (scanf_s("%63s", buf, 0x40) <= 0) {
        puts("Wrong!");
        return 0;
    }
    if (check_flag(buf)) {
        puts("Correct!");
    } else {
        puts("Wrong!");
    }
    return 0;
}
```

先来一个简单的找找感觉。（复制粘贴时尽量不要直接理解源代码）

拿到 IDA 的结果，进入 `main` 函数。伪 C + 图形界面汇编 理解程序。这只是一个简单的密码验证程序。

简单到只有**一个主函数**和一个调用的加密函数。

主函数是**接收输入和输出**，`check_flag` 是**加密及验证**。

加密：$((input[i]\oplus 0x5A)+i)\bmod 256=0x08$

解密：$input[i]=((0x08-i)\bmod256)\oplus0x5A$

不过这里有两个缺陷，也是刻意如此设计。因为这些东西伪代码是不会显示出来的。这也是为什么伪代码只看逻辑的原因，因为**伪代码不可信**。

首先就是非常明显的输入与验证字符长度问题。长度检查的逻辑是**循环检查前八个字节不为 0 且长度必须大于等于8**，超出部分不再检查。而输入字符串 `"%63s"` 一共可写入 63 个字符！

其次的就是重点（**伪代码不可信**）。汇编中，明显写出：

```asm
mov     r8d, 40h ; '@'
lea     rdx, [rbp+0F0h+buf]
lea     rcx, a63s       ; "%63s"
```

**被分配的空间**只有 `40h`，x64 换算为 8 字节。而 `scanf` **最多可以写入 63 个字符加终止符**。这些东西并不会写在伪代码中。IDA 的伪代码只是工具伪造的并非源代码。**这实际上引入了栈缓冲区溢出漏洞。**

---

**接下来入动态分析：x64dbg 现场**

“大胆假设，小心求证。” 在逆向中，“大胆假设” 就是在 IDA 的静态分析中得出的结论，“小心求证” 就是在 x64dbg 中通过追踪输入的 “污点数据” 得到验证。这或许是多此一举，但是在程序加入各种混淆 + 反调试下，动态调试就显得非常有必要了。

在 IDA 中**找到** `scanf` 输入那行并在 x64dbg **下断点**。输入字符串并直接在内存窗口里选中这几个字节下**硬件访问断点**。

**任何一条指令只要读取或修改了输入**，x64dbg 就会瞬间断下来。不需要管程序外面套了多少层壳、多少垃圾循环，只要顺着每次断下来的指令（`xor`、`add`、`shl`），就能亲眼看着输入一步步被揉捏变形，直到它去跟某个神秘常量做 `cmp`。

---

### L2 -- 控制流混淆 1

```cpp
#include <stdio.h>
#include <Windows.h>
#include <stdint.h>

typedef int (*CHECK_FN)(
    const unsigned char* input,
    const unsigned char* table
);

static volatile int g_state = 0;

static const unsigned char g_table[8] = {
    0x08, 0x08, 0x08, 0x08,
    0x08, 0x08, 0x08, 0x08
};

__declspec(noinline)
int sub_140001500(void)
{
    if (IsDebuggerPresent())
        return 1;

    return 0;
}

__declspec(noinline)
const unsigned char* sub_140001600(int selector)
{
    if (selector == 0)
        return g_table;

    return NULL;
}

__declspec(noinline)
int sub_140001710(
    const unsigned char* input,
    const unsigned char* table)
{
    if (!input || !table)
        return 0;

    for (int i = 0; i < 8; i++)
    {
        unsigned char value = input[i];

        if (value == 0)
            return 0;

        value ^= 0x5A;
        value = (unsigned char)(value + i);

        if (value != table[i])
            return 0;
    }

    return 1;
}

__declspec(noinline)
int sub_140001700(
    const unsigned char* input,
    const unsigned char* table)
{
    CHECK_FN fn = sub_140001710;

    return fn(input, table);
}

__declspec(noinline)
int sub_140001200(const unsigned char* input)
{
    if (sub_140001500())
        return 0;

    g_state = 1;

    while (1)
    {
        switch (g_state)
        {
        case 1:
        {
            const unsigned char* table =
                sub_140001600(0);

            if (!table)
            {
                g_state = 3;
                break;
            }

            int result = sub_140001700(input, table);

            if (result)
                g_state = 2;
            else
                g_state = 3;

            break;
        }

        case 2:
            return 1;

        case 3:
            return 0;

        default:
            return 0;
        }
    }
}

int main(void)
{
    char serial[64] = { 0 };

    printf("Serial: ");

    if (scanf_s("%63s", serial, (unsigned)sizeof(serial)) != 1)
        return 0;

    if (sub_140001200((const unsigned char*)serial))
        puts("Correct!");
    else
        puts("Wrong!");

    return 0;
}
```

我说白了这东西属实是让人两眼一黑。

![屏幕截图 2026-12-17 191356](./../img/posts/ida_dbg/屏幕截图 2026-12-17 191356.png)

这是典型的 “状态机化 / 控制流扁平化”。平时遇到这种东西交给 deflat 就可以了。不过这是一个简单的程序，所以理解一下还是有必要的。

修复就是把**状态分发器**变成**线性顺序**。

代码原意：如果没有调试则进入状态分发器，初始状态为 1，如果 `sub_140001700` 执行成功则状态更新为 2，失败则更新为 3。

线性顺序：如果没有调试则执行 `sub_140001700`，若成功返回 1，失败返回 0。

这里其实还包括 **状态追踪**、**间接跳转** 等。

比如：

```asm
mov eax, [g_state]
xor eax, 5Ah
cmp eax, 5Bh
jz  loc_A

cmp eax, 59h
jz  loc_B

jmp loc_C
```

**状态追踪**：进入 `loc_c` 需要找到原始的状态值。

```asm
mov eax, [g_state]
jmp qword ptr [table+rax*8]
```

**间接跳转**：需要恢复跳转表、计算目标地址。

---

### L2 -- 控制流混淆 2

```cpp
#include <stdio.h>
#include <Windows.h>
#include <stdint.h>
#include <intrin.h>

#pragma intrinsic(_rotl)

typedef int (*CHECK_FN)(
    const unsigned char*,
    const unsigned char*,
    unsigned int
);

static volatile unsigned int g_state = 0;
static volatile unsigned int g_substate = 0;
static volatile unsigned int g_counter = 0;

static const unsigned char g_table[12] = {
    0x31, 0x72, 0x19, 0xA4,
    0x55, 0x20, 0x81, 0x43,
    0x92, 0x17, 0x64, 0xB0
};

static const unsigned char g_mask[12] = {
    0x5A, 0x13, 0xC7, 0x29,
    0x81, 0x44, 0x36, 0xF0,
    0x72, 0xA1, 0x08, 0xD3
};

__declspec(noinline)
unsigned int sub_140001500(void)
{
    unsigned int result = 0;

    if (IsDebuggerPresent())
        result |= 1;

    if (CheckRemoteDebuggerPresent(
        GetCurrentProcess(),
        (PBOOL)&result))
        result |= 2;

    return result & 3;
}

__declspec(noinline)
unsigned int sub_140001600(unsigned int value)
{
    value ^= 0x5A17;
    value = _rotl(value, 7);
    value += 0x1937;

    return value;
}

__declspec(noinline)
int sub_140001710(
    const unsigned char* input,
    const unsigned char* table,
    unsigned int seed)
{
    if (!input || !table)
        return 0;

    unsigned int state = seed;

    for (unsigned int i = 0; i < 12; i++)
    {
        unsigned char value = input[i];

        if (value == 0)
            return 0;

        value ^= g_mask[i];

        state = _rotl(state, 3);
        state += (unsigned int)(value ^ i);

        unsigned char expected =
            (unsigned char)(table[i] ^ (state & 0xFF));

        if (expected != (unsigned char)(value + i))
            return 0;
    }

    return input[12] == 0;
}

__declspec(noinline)
int sub_140001700(
    const unsigned char* input,
    const unsigned char* table,
    unsigned int seed)
{
    CHECK_FN fn = sub_140001710;

    return fn(input, table, seed);
}

__declspec(noinline)
unsigned int sub_140001800(unsigned int value)
{
    value ^= 0xA53C;
    value = _rotl(value, 5);
    value += 0x2719;

    return value;
}

__declspec(noinline)
int sub_140001200(const unsigned char* input)
{
    unsigned int anti = sub_140001500();

    if (anti)
    {
        g_state = 0xDEAD;
        return 0;
    }

    g_state = 0x11;
    g_substate = 0x20;
    g_counter = 0;

    while (1)
    {
        switch (g_state)
        {
        case 0x11:
        {
            g_substate ^= 0x37;
            g_state = sub_140001600(g_substate) & 0xFF;
            break;
        }

        case 0xA7:
        {
            unsigned int seed =
                sub_140001800(g_counter + 0x1234);

            int result = sub_140001700(
                input,
                g_table,
                seed
            );

            g_state = result ? 0xB2 : 0xC3;
            break;
        }

        case 0xB2:
            return 1;

        case 0xC3:
            return 0;

        default:
            g_state = 0xA7;
            break;
        }
    }
}

int main(void)
{
    unsigned char input[64] = { 0 };

    printf("Enter serial: ");

    if (scanf_s("%63s", (char*)input,
        (unsigned int)sizeof(input)) != 1)
        return 0;

    if (sub_140001200(input))
        puts("Correct!");
    else
        puts("Wrong!");

    return 0;
}
```

这次重点加入了**间接跳转、运行时状态计算、反调试分支和间接函数调用**。

- **1. 定位核心函数**（IDA 分析完毕就是状态机所在函数）；
- **2. 定位状态变量**（g_state）；
- **3. 恢复状态映射**（57005 触发反调试；17 初始；167 循环初始；178 成功；195 失败）；
- **4. 建立控制流图**（先检验调试，然后检验，再对输出进行加密算法，最后检验）；
- **5. 设置动态断点**（偏移 0x1465 输入，偏移 0x100E 反调试，偏移 0x1210 核心算法）；
- **6. 动态验证**
- **7. 追踪核心算法**（步步跟随写原算法再写逆向还原算法）

基本就是先静态分析算法，如果程序是非常大的状态编码分析就交给 deflat，然后再动态调试，标出断点，反复执行试错，最后跟进算法。一定要动态调试，这非常重要。

在偏移 0x100E 处将 RAX 的值改为 0，再传入偏移地址进行对比就不会被调走。这是最简单的反调试绕过。所以接下来进入反调试对抗。

---

### L3 -- 反调试对抗

```cpp
#include <Windows.h>
#include <winternl.h>
#include <intrin.h>
#include <cstdint>
#include <cstdio>
#include <cstring>

#pragma intrinsic(__rdtsc)
#pragma intrinsic(__readgsqword)

typedef LONG(NTAPI* NtQueryInformationProcess_t)(
    HANDLE,
    ULONG,
    PVOID,
    ULONG,
    PULONG
);

static const unsigned char g_mask[12] = {
    0x5A, 0x13, 0xC7, 0x29,
    0x81, 0x44, 0x36, 0xF0,
    0x72, 0xA1, 0x08, 0xD3
};

static const unsigned char g_expected[12] = {
    0x08, 0x57, 0x93, 0x6F,
    0xD7, 0x1C, 0x85, 0xC5,
    0x3D, 0x99, 0x44, 0xEB
};

__declspec(noinline)
bool guard_api()
{
    if (IsDebuggerPresent())
        return true;

    BOOL remote = FALSE;

    if (CheckRemoteDebuggerPresent(
        GetCurrentProcess(), &remote))
    {
        if (remote)
            return true;
    }

    return false;
}

__declspec(noinline)
bool guard_peb()
{
#ifdef _M_X64
    unsigned char* peb =
        reinterpret_cast<unsigned char*>(
            __readgsqword(0x60)
        );

    if (peb[2] != 0)
        return true;

    ULONG ntGlobalFlag =
        *reinterpret_cast<volatile ULONG*>(
            peb + 0xBC
        );

    if (ntGlobalFlag & 0x70)
        return true;
#endif

    return false;
}

__declspec(noinline)
bool guard_native()
{
    HMODULE ntdll = GetModuleHandleW(L"ntdll.dll");

    if (!ntdll)
        return false;

    auto NtQueryInformationProcess =
        reinterpret_cast<NtQueryInformationProcess_t>(
            GetProcAddress(
                ntdll,
                "NtQueryInformationProcess"
            )
        );

    if (!NtQueryInformationProcess)
        return false;

    ULONG_PTR debugPort = 0;

    LONG status = NtQueryInformationProcess(
        GetCurrentProcess(),
        7,
        &debugPort,
        sizeof(debugPort),
        nullptr
    );

    if (status >= 0 && debugPort != 0)
        return true;

    ULONG debugFlags = 1;

    status = NtQueryInformationProcess(
        GetCurrentProcess(),
        0x1F,
        &debugFlags,
        sizeof(debugFlags),
        nullptr
    );

    if (status >= 0 && debugFlags == 0)
        return true;

    HANDLE debugObject = nullptr;

    status = NtQueryInformationProcess(
        GetCurrentProcess(),
        0x1E,
        &debugObject,
        sizeof(debugObject),
        nullptr
    );

    if (status >= 0 && debugObject != nullptr)
    {
        CloseHandle(debugObject);
        return true;
    }

    return false;
}

__declspec(noinline)
bool guard_timing()
{
    volatile unsigned int value = 0;

    unsigned __int64 start = __rdtsc();

    for (volatile unsigned int i = 0; i < 10000; i++)
    {
        value += (i ^ 0x5A);
    }

    unsigned __int64 end = __rdtsc();

    if (end - start > 50000000ULL)
        return true;

    return false;
}

__declspec(noinline)
bool sub_140001710(
    const unsigned char* input)
{
    if (!input)
        return false;

    if (guard_native())
        return false;

    for (unsigned int i = 0; i < 12; i++)
    {
        unsigned char value = input[i];

        if (value == 0)
            return false;

        value ^= g_mask[i];

        value = static_cast<unsigned char>(
            value + i
        );

        if (value != g_expected[i])
            return false;

        if (i == 5)
        {
            if (guard_timing())
                return false;
        }
    }

    return input[12] == 0;
}

__declspec(noinline)
bool sub_140001700(
    const unsigned char* input)
{
    using CHECK_FN =
        bool(*)(const unsigned char*);

    CHECK_FN fn = sub_140001710;

    return fn(input);
}

int main()
{
    unsigned char input[64] = {};

    printf("Enter serial: ");

    if (scanf_s(
        "%63s",
        reinterpret_cast<char*>(input),
        static_cast<unsigned int>(sizeof(input))
    ) != 1)
    {
        return 0;
    }

    if (guard_api())
    {
        puts("Environment rejected.");
        return 0;
    }

    if (guard_peb())
    {
        puts("Environment rejected.");
        return 0;
    }

    if (sub_140001700(input))
        puts("Correct!");
    else
        puts("Wrong!");

    return 0;
}

```

**不要把所有反调试检测都当成同一种东西。** API 检测、PEB 检测、Native API 检测、时间检测，它们的证据和绕过思路并不一样。

这次目标不是找到算法并做破解，而是调试时绕过重重反调试最后完整退出即宣布胜利。

*正在加载中......* 😀

------

如果你在阅读时发现了任何错误，请评论或发邮件告诉我，因为错误是学习和发展的一部分！
