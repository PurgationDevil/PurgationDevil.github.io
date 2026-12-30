---
layout: post
title: "逆向 -- IDA 与 DBG"
toc: true
date: 2026-12-30
categories: 分类名称
tags: [逆向工程]
---

## 操作环境

win 10 / 11 系统，Visual Studio 或 Visual Studio Code，IDA_Pro，x64dbg。

本文章环境：win 11 系统，Visual Studio 2022，IDA_Pro 9.4 美化版，x64dbg。（其他配置细节设置上可能会有差异）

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

汇编视图在 `mov r8, rdi` （`main` 的第一个传入参数）这里下断点并步入 `main` 函数就会发现：传入了两个地址和一个 “1”。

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

*怎样做会毁掉一个人？*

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

*你在思考吗？你跟着动手做了吗？你在看文章解析前自己分析了吗？*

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

*毁掉一个人很简单，只需要在祂每次思考前告诉他答案。*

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

*一定要自己一遍遍地动态调试。*

```cpp
#include <Windows.h>
#include <intrin.h>
#include <cstdint>
#include <cstdio>
#include <cstring>

#pragma intrinsic(__readgsqword)

static uint32_t g_debug_score = 0;
static uint32_t g_result = 0;

static const uint32_t g_expected = 0x52FDCED0;

static uint32_t detect_api()
{
    uint32_t result = 0;

    if (IsDebuggerPresent())
        result |= 0x01;

    BOOL remote_debugger = FALSE;

    if (CheckRemoteDebuggerPresent(
        GetCurrentProcess(),
        &remote_debugger))
    {
        if (remote_debugger)
            result |= 0x02;
    }

    return result;
}

static uint32_t detect_peb()
{
#ifdef _WIN64
    unsigned char* peb =
        reinterpret_cast<unsigned char*>(
            __readgsqword(0x60));

    return peb[2] ? 0x04 : 0;
#else
    return 0;
#endif
}

static uint32_t collect_debug_info()
{
    uint32_t score = 0;

    score |= detect_api();
    score |= detect_peb();

    return score;
}

static void calculate_hash(
    const char* input,
    uint32_t seed,
    uint32_t* result)
{
    unsigned int length =
        static_cast<unsigned int>(strlen(input));

    unsigned char work[8] = {};

    uint32_t accumulator = 0x31415926 ^ seed;

    for (unsigned int i = 0; i < length; ++i)
    {
        unsigned char ch =
            static_cast<unsigned char>(input[i]);

        accumulator ^= (ch + i) * 0x45D9F3B;

        accumulator = (accumulator << 7) |
            (accumulator >> 25);

        if (i == 2)
        {
            if (IsDebuggerPresent())
                accumulator ^= 0xA17C39E5;
        }

#ifdef _WIN64
        if (i == 5)
        {
            unsigned char* peb =
                reinterpret_cast<unsigned char*>(
                    __readgsqword(0x60));

            if (peb[2])
                work[1] ^= 0x6D;
        }
#endif

        if (i == 8)
        {
            LARGE_INTEGER a{}, b{};

            QueryPerformanceCounter(&a);

            volatile unsigned int noise = 0;

            for (unsigned int j = 0; j < 10000; ++j)
                noise += j ^ (j >> 2);

            QueryPerformanceCounter(&b);

            if ((b.QuadPart - a.QuadPart) > 1000)
                work[3] ^= 0x39;
        }

        work[i % 8] ^= static_cast<unsigned char>(
            accumulator >> ((i % 4) * 8));
    }

    for (unsigned int i = 0; i < 8; ++i)
    {
        accumulator ^= work[i];
        accumulator = (accumulator << 3) |
            (accumulator >> 29);
    }

    *result = accumulator;
}

static bool validate(const char* input)
{
    uint32_t seed =
        0x811C9DC5 ^ (g_debug_score * 0x13579BDF);

    calculate_hash(input, seed, &g_result);

    return g_result == g_expected;
}

int main()
{
    char input[64] = {};

    printf("Input serial: ");

    if (scanf_s("%63s", input,
        static_cast<unsigned int>(sizeof(input))) != 1)
    {
        return 0;
    }

    g_debug_score = collect_debug_info();

    bool success = validate(input);

    if (success)
        printf("Validation successful!\n");
    else
        printf("Validation failed!\n");

    return 0;
}
```

**不要把所有反调试检测都当成同一种东西。** API 检测、PEB 检测、Native API 检测、时间检测，它们的证据和绕过思路并不一样。

这次目标不是找到算法并做破解，而是调试时绕过反调试最后完整退出即宣布胜利。

这次程序并非改返回值或改路径就可以通过。

程序很短，应该不难看出来，两个部分、三种反调试检测。这三次检测都不能直接 `nop`。其中 `collect_debug_info` 逻辑清晰且很好改，无论是改 `if` 返回值还是直接修改 rcx 为 0  都可行。

第二段检测非常复杂，这还是知道有反调试的前提下，如果贸然调试必定会被绕得一头雾水。这也是静态分析的必要性。在伪C的情况下看这一段的逻辑：当 i 等于 2、5、8 的时候要检测，这个时候如果**绕过条件检测**，或者让这些检测**变成非反调试的状态值**就可以达成绕过检测。

具体流程：

- 输入 input；
- 计算 seed；
- 初始化 accumulator；
- 逐字符处理：
    - XOR 字符及索引；
    - 乘法混合；
    - 循环移位；
    - 反调试检测：
        - 修改 accumulator；
        - 修改 work[]；
- work[] 汇总反馈
- 写入 g_result
- 与 g_expected 比较

这道题是哈希值检验，并没有原文密文一说，所以没有正确答案，甚至需要爆破，所以这道题能在调试过程中能绕过反调试就可以了。CTF 不会考这种没有固定答案的题，未来遇到交给 AI 就可以了。

---

### L4 -- 反反汇编

*运行时的程序永远是对的，但运行的是它运行的；而 IDA 只是一个自动化的工具，不是万能的。*

####  1. 指令边界欺骗

*有的时候即使 IDA 报错了也不影响分析，这就要看题的难度了。*

由于 VS2022 不支持传统的 `__asm` 内联汇编。所以如果要精确控制 x64 指令，可以单独编写 MASM `.asm` 文件，再与 C++ 项目链接。（人话：两个文件生成一个 EXE，但需要额外配置）

![屏幕截图 2026-12-21 194419](./../img/posts/ida_dbg/屏幕截图 2026-12-21 194419.png)

首先再生成一个 `.asm` 文件。

在「解决方案资源管理器」里，**开启项目的 MASM 构建自定义**：**右键点击项目名** -> **生成依赖项** -> **生成自定义** -> 勾选 **`masm (.targets, .props)`** -> 确定。

在「解决方案资源管理器」里，**右键点击 `.asm` 文件** -> **属性** -> 在「常规」-> **项类型** 的下拉菜单中选择 **`Microsoft Macro Assembler`** -> 确定。

![屏幕截图 2026-12-21 192610](./../img/posts/ida_dbg/屏幕截图 2026-12-21 192610.png)

```cpp
#include <Windows.h>
#include <cstdio>
#include <cstdint>

extern "C" int ObfuscatedCheck(uint32_t input);

static uint32_t transform(uint32_t x)
{
    x ^= 0x13579BDF;
    x = (x << 5) | (x >> 27);
    x += 0x2468ACE0;
    return x;
}

int main()
{
    uint32_t input = 0;
    printf("Input number: ");

    if (scanf_s("%u", &input) != 1)
        return 0;

    uint32_t value = transform(input);

    int result = ObfuscatedCheck(value);

    if (result == 1)
        printf("Check passed.\n");
    else
        printf("Check failed.\n");

    return 0;
}
```

```asm
.code

PUBLIC ObfuscatedCheck

ObfuscatedCheck PROC

    mov     rax, rcx
    xor     eax, 0A5A5A5A5h
    rol     eax, 7
    jmp     short real_code
    db      0E8h
    db      90h
    db      90h
    db      90h
    db      90h
    db      0C3h

real_code:

    xor     eax, 013579BDFh
    add     eax, 02468ACE0h
    cmp     eax, 012345678h
    jne     failed
    mov     eax, 1
    ret

failed:

    xor     eax, eax
    ret

ObfuscatedCheck ENDP

END
```

这次我们仅做观察不深入分析。

重点观察：

- IDA 如何处理偏移 0x12AD 的代码？
- 如果把光标放在 `db` 区域中间，按 `C` 转换成代码，会出现什么？
- 在 `ObfuscatedCheck` 入口下断点，单步执行到 `jmp`，观察 RIP 的变化，确认 `db` 区域是否真的执行。
- 在有干扰的情况下，静态分析和动态执行的结果有什么区别？
- 假设我们把 `jmp real_code` 删除，让 CPU 从 `db` 区域开始执行，会发生什么？

IDA 会识别出偏移 0x12AD 可能有误所以当作数据处理。如果强制转代码也会红色高亮告诉用户这里是无效地址。

而在 x64dbg 中，CPU 会把偏移 0x12AD 这里当作合法机器码（因为由于有跳转所以程序是可完整执行的）。如果把 `jmp real_code` 删除，并让 CPU 从 `db` 区域开始执行：运行报错，**dbg 会阻止并明确告诉用户出现异常**，如果**执意 F9 运行**会导致用户态**程序崩溃**强制退出进程。

**错误解码不只是让 IDA 看不懂，也可能让程序进入完全错误的执行路径。**🧐

![屏幕截图 2026-12-22 181933](./../img/posts/ida_dbg/屏幕截图 2026-12-22 181933.png)

这是报错时的情形。可以看到：`Access Violation`（访问冲突），此时的 `RIP` 寄存器已经是指向不存在的虚拟地址了，而且报错位置也是跳转后的位置。

地址计算（不重要）：

原始公式：$Target=RIP_{\text{next}}+\operatorname{SignExtend}(rel32)$

CALL 指令位于：0x00007FF6AA0812AD

RIP_next：0x00007FF6AA0812B2

机器码：E8 90 90 90 90

目标地址：0x00007FF63A98A342

带入得到：rel32 = -0x6F6F6F70

0x90909090 按照 int32_t 解释就是 -0x6F6F6F70

---

#### 2. 重叠指令

*不是只有导航栏变红才有反反汇编。*

```cpp
#include <Windows.h>
#include <cstdio>
#include <cstdint>

extern "C" int OverlapCheck(uint32_t input);

int main()
{
    uint32_t input = 0;
    printf("Input number: ");

    if (scanf_s("%u", &input) != 1)
        return 0;

    int result = OverlapCheck(input);

    if (result == 1)
        printf("Check passed.\n");
    else
        printf("Check failed.\n");

    return 0;
}
```

```asm
.code
PUBLIC OverlapCheck

OverlapCheck PROC

    mov eax, ecx
    jmp short overlap_bytes + 2

overlap_bytes:

    db 066h, 0B8h
    db 0B8h, 01h, 00h, 00h, 00h
    ret

OverlapCheck ENDP
END
```

这一次 IDA 在 `OverlapCheck` 处直接崩溃了。在导航栏中看不见（不是大片红，那种是栈污染）。在伪 C 视图中会看见 `JUMPOUT`。

![屏幕截图 2026-12-23 111050](./../img/posts/ida_dbg/屏幕截图 2026-12-23 111050.png)

可以试着用 IDA 的调试器，在偏移 `0x1250` 下断点看看 IDA 如何处理。

反反汇编这里允许看源码。真正的重叠发生在这段：

```asm
overlap_bytes:
    db 066h, 0B8h
    db 0B8h, 01h, 00h, 00h, 00h
    ret
```

**入口一：从起始地址开始**（x64dbg）

```asm
66 B8 B8 01       mov ax, 01B8h
00 00             add byte ptr [rax], al
00 C3             add bl, al
```

**入口二：从 起始地址+2 开始**

```asm
B8 01 00 00 00    mov eax, 1
C3                ret
```

同一片字节，因为入口不同，CPU 得到了不同的指令划分。

IDA 的问题在于静态分析需要识别指令边界和控制流关系。当跳转直接进入另一条指令的内部时，原有的反汇编边界就可能产生冲突，进而导致伪代码出现 `JUMPOUT`。

换个更容易理解的说法：`jz short near ptr overlap_bytes+2` 本应该在 + 2 的位置**继续执行代码**，结果由于 IDA 是**静态分析**所以不得不**从头到尾分析**。所以发生错误。

这不是程序执行异常，而是静态分析器难以将这段控制流整理成普通的结构化伪 C。

| 概念         | 含义                                       |
| ------------ | ------------------------------------------ |
| 花指令       | 用无意义或误导性的指令干扰分析             |
| 错误指令边界 | 从不正确的位置开始解码，导致指令解释不同   |
| 重叠指令     | 同一片字节可以从不同入口解码成不同指令序列 |

这道题可以改成：入口由条件分支决定；两条路径进入同一片重叠字节的不同位置；两条路径最终都能正常返回。这才是重叠指令最阴的地方。

搞明白错误缘由，再让 IDA 重新识别就简单了。把光标停在 `mov ax, 1B8h` 上，按 `U` 还原为数据，这时候 `overlap_bytes+2` 会变成一个真实的虚拟地址。把光标移到这个虚拟地址上，按 `C` 这里就会瞬间变成干净的 `mov eax, 1` 和 `ret`。

---

#### 3. 不透明谓词

*知道如何用真话骗人吗？*

```cpp
#include <Windows.h>
#include <cstdio>
#include <cstdint>

extern "C" int OpaqueCheck(uint32_t input);

int main()
{
    uint32_t input = 0;
    printf("Input number: ");

    if (scanf_s("%u", &input) != 1)
        return 0;

    int result = OpaqueCheck(input);

    if (result == 1)
        printf("Check passed.\n");
    else
        printf("Check failed.\n");

    return 0;
}
```

```asm
.code

PUBLIC OpaqueCheck

OpaqueCheck PROC

    mov eax, ecx
    imul eax, ecx
    and eax, 3
    cmp eax, 2
    je fake_path

real_path:
    mov eax, 1
    ret

fake_path:
    mov eax, 0
    ret

OpaqueCheck ENDP

END
```

线性汇编，没问题；图形汇编，没问题；伪 C，没问题。这是一个找问题的游戏。。。

但是无论输入什么数字都是 `Check failed.`。

- **谓词（Predicate）**：在编程和逻辑里，就是指一个判断**真 / 假的条件**。
- **不透明（Opaque）**：相对于 “透明（一眼就能看穿）”，这里是指对**静态分析工具或逆向分析者**来说，这个条件像是被装进了一个不透明的盒子里。

在这段代码里，就是 `cmp eax, 2` 配合 `je fake_path` 这个分支条件。

表面上看，它用到了用户输入的参数 `ecx`，IDA 会觉得“这取决于运行时输入，所以 `real_path` 和 `fake_path` 都有可能执行”。

但它真正暗含的意思是：**写代码的人提前在数学上算死了这个分支的真假（恒真或恒假），但故意把它伪装成一个依赖变量的动态判断，用来欺骗静态分析。**

在数学上，任何整数的平方除以 4，余数**只可能是 0 或 1**，所以它**永远不可能等于 2**。

这种数学方程判断可以交给 z3。

因此 `je fake_path` 就是一个**恒假的不透明谓词**，`fake_path` 是一段永远不会被执行到的 “死代码”，但 IDA 反编译出来还是会老老实实地给你画出一个 `if ... else ...` 来干扰分析。

这仅仅只是一个不透明谓词构造，如果数量足够多，老老实实地把假分支当成真逻辑去分析，甚至会导致路径爆炸。

针对这些 “说真话的骗子” 代码，直接修改正确跳转并批量 `nop`（洁癖）。

在实际的加壳或代码混淆里，花指令和不透明谓词往往是**打配合**的：先用**不透明谓词**制造一个 “看起来可能走、实际上永远不走” 的分支，然后在那个假分支里塞满**花指令**甚至非法字节。这样 IDA 顺着控制流去分析那个假分支时，就会直接被卡死或爆出一堆 `JUMPOUT`。

---

#### 4. 间接控制流 + 数据流干扰

*逆向工程需要足够的耐心与细心。*

```cpp
#include <Windows.h>
#include <cstdio>
#include <cstdint>

extern "C" int ObfuscatedFlow(uint32_t input);

int main()
{
    uint32_t input = 0;
    printf("Input number: ");

    if (scanf_s("%u", &input) != 1)
        return 0;

    int result = ObfuscatedFlow(input);

    if (result == 1)
        printf("Check passed.\n");
    else
        printf("Check failed.\n");

    return 0;
}
```

```asm
.code

PUBLIC ObfuscatedFlow

ObfuscatedFlow PROC

    mov r11d, ecx
    mov r10d, ecx
    lea rax, even_path
    lea rdx, odd_path
    test ecx, 1
    cmovne rax, rdx
    jmp rax

even_path:

    xor r10d, 05A3C91E7h
    xor r10d, 05A3C91E7h
    jmp join_path

odd_path:

    add r10d, 12345678h
    sub r10d, 12345678h
    jmp join_path

join_path:

    cmp r10d, r11d
    sete al
    movzx eax, al
    ret

ObfuscatedFlow ENDP

END
```

这次的跳转不再是写在脸上了，此时的伪 C 已经几乎不可读。如果想恢复伪 C，需要自己修复跳转逻辑。

重头戏就在 `ObfuscatedFlow` 这个函数中。

```asm
lea     rax, even_path	;RAX = even_path 地址
lea     rdx, odd_path	;RDX = odd_path 地址
test    ecx, 1			;检查输入最低位
cmovnz  rax, rdx		;如果 ZF=0，RAX=RDX
jmp     rax				;跳转到 RAX 指向的位置
```

因此，概念上可以把它还原成：

```asm
test ecx, 1
jz even_path
jmp odd_path
```

其他 3 行全 `nop` 掉。所以最终的伪 C：

```cpp
__int64 __fastcall ObfuscatedFlow()
{
  return 1;
}
```

这是正确的，如果是已确认无误后的汇编，可以选择永远相信 IDA。（仅逻辑）

我们看看发生了什么。

修改后：

```
test ecx, 1
jnz odd_path
jmp even_path
```

现在控制流变得非常明确，IDA 不再需要追踪寄存器中的代码地址，也不需要推断间接跳转目标，它可以直接恢复两个基本块之间的控制流关系。

> 为什么伪 C 只剩下 return 1？

因为后面两条路径分别做了：

```asm
; even_path
xor r10d, 05A3C91E7h
xor r10d, 05A3C91E7h

; odd_path
add r10d, 12345678h
sub r10d, 12345678h
```

两组操作都恢复了 `r10d` 原值。

而最开始：

```asm
mov r11d, ecx
mov r10d, ecx
```

因此最终：

```asm
cmp r10d, r11d
sete al
movzx eax, al
```

比较结果永远相等，函数必然返回 1。

所以 IDA 直接写 `return 1;` 在语义上完全正确。

---

#### 5. 动态计算跳转目标

*高深度思考 90 分钟；放空大脑 20 分钟。这是大脑的理论最优效率。（放空大脑不包括玩游戏 / 刷视频）*

```cpp
#include <Windows.h>
#include <cstdio>
#include <cstdint>

extern "C" int DynamicFlow(uint32_t input);

int main()
{
    uint32_t input = 0;
    printf("Input number: ");

    if (scanf_s("%u", &input) != 1)
        return 0;

    int result = DynamicFlow(input);

    if (result == 1)
        printf("Check passed.\n");
    else
        printf("Check failed.\n");

    return 0;
}
```

```asm
OPTION CASEMAP:NONE

.data

ALIGN 8
target_table QWORD 0, 0

.code

PUBLIC DynamicFlow

DynamicFlow PROC

    mov r11d, ecx
    mov r10d, ecx
    lea rax, even_path
    mov rdx, 05A5A5A5A5A5A5A5h
    xor rax, rdx
    lea rdx, target_table
    mov QWORD PTR [rdx], rax
    lea rax, odd_path
    mov rdx, 05A5A5A5A5A5A5A5h
    xor rax, rdx
    lea rdx, target_table
    mov QWORD PTR [rdx+8], rax
    mov eax, ecx
    and eax, 1
    lea rdx, target_table
    mov rax, QWORD PTR [rdx + rax*8]
    xor rax, 05A5A5A5A5A5A5A5h
    jmp rax

even_path:

    xor r10d, 013579BDFh
    xor r10d, 013579BDFh
    jmp join_path

odd_path:

    add r10d, 02468ACE0h
    sub r10d, 02468ACE0h
    jmp join_path

join_path:

    cmp r10d, r11d
    sete al
    movzx eax, al
    ret

DynamicFlow ENDP

END
```

这次的源代码照比上一个源代码没有多大的改动，不过这次静态分析会变得有一定的难度。

伪 C 中，不再是不可读的，而是比较乱的，需要耐心理解。

两次异或相同的数得到原数，加减各一次相同的数得原数。

动态调试输入奇数 / 偶数最后都返回 1。

自己再分析分析吧，没什么可写的。

---

### L5 -- 动态 API 解析

*在陌生人面前，所有人都会伪装自己；只有在最亲的人面前，才会露出自己最真实的一面。*

```cpp
#include <Windows.h>
#include <cstdio>
#include <cstdint>

typedef BOOL(WINAPI* CreateProcessFunc)(
    LPCSTR,
    LPSTR,
    LPSECURITY_ATTRIBUTES,
    LPSECURITY_ATTRIBUTES,
    BOOL,
    DWORD,
    LPVOID,
    LPCSTR,
    LPSTARTUPINFOA,
    LPPROCESS_INFORMATION
);

static void DecodeName(char* output)
{
    const unsigned char encoded[] = {
    0x19, 0x28, 0x3F, 0x3B, 0x2E, 0x3F, 0x0A, 0x28,
    0x35, 0x39, 0x3F, 0x29, 0x29, 0x1B
};

    for (unsigned int i = 0; i < sizeof(encoded); ++i)
        output[i] = (char)(encoded[i] ^ 0x5A);

    output[sizeof(encoded)] = '\0';
}

int main()
{
    HMODULE module = GetModuleHandleA("kernel32.dll");

    if (!module)
        return 0;

    char api_name[32] = {};
    DecodeName(api_name);

    FARPROC address = GetProcAddress(module, api_name);

    if (!address)
    {
        printf("Resolution failed.\n");
        return 0;
    }

    CreateProcessFunc create_process =
        reinterpret_cast<CreateProcessFunc>(address);

    STARTUPINFOA startup = {};
    PROCESS_INFORMATION process = {};

    startup.cb = sizeof(startup);

    char command[] = "C:\\Windows\\System32\\calc.exe";

    BOOL result = create_process(
        nullptr,
        command,
        nullptr,
        nullptr,
        FALSE,
        0,
        nullptr,
        nullptr,
        &startup,
        &process
    );

    printf("Result: %d\n", result);

    if (result)
    {
        CloseHandle(process.hThread);
        CloseHandle(process.hProcess);
    }

    return 0;
}
```

反反汇编先告一段落，所以暂时用不上汇编了，仅 cpp 生成就可以了。

这次重点观察：

- Imports 中是否存在 `CreateProcessA`？
- Strings 中是否存在 `CreateProcessA`？
- `DecodeName` 函数究竟生成了什么？
- `GetProcAddress` 的第二个参数来自哪里？
- 得到的函数地址最终如何被调用？

x64dbg 动态分析时，断点设置在：

| 位置                    | 观察目标                  |
| ----------------------- | ------------------------- |
| `DecodeName` 返回处     | 解密后的 API 名称         |
| `GetProcAddress` 调用处 | RCX、RDX 参数及返回值 RAX |
| 函数指针调用处          | 实际调用的目标地址        |

由于 x64dbg 出现了一点问题，所以我暂时用 ida 的内置调试器调试。

![屏幕截图 2026-12-30 132501](./../img/posts/ida_dbg/屏幕截图 2026-12-30 132501.png)

有些恶意软件在静态工具（IDA）里看，**导入表（Imports）里没有、字符串（Strings）里也没有**，但一运行起来就能偷偷启动别的程序。比如目前在分析的程序：明明没有明文调用程序，却调用了计算器（calc.exe）。

- **先计算（解密字符串）`DecodeName`**
- **再调用查找（拿模块 + 查地址）`GetModuleHandleA("kernel32.dll")`**
- **最后调用这个位置（间接调用）`call  [rsp+186h+create_process]`**

所以静态分析看不到真实 API 名称和直接调用关系，动态调试时仍然可以解析出函数地址，再通过函数指针执行它。

另外，Imports 里没有 `CreateProcessA`，不代表程序没有使用它；这正是动态解析值得分析的地方。😎

---

### L6 -- 栈指针混淆

前面或许都见过栈指针混淆，这次了系统地学它。

**先认识一个关键问题**

Windows x64 下，`RSP` 是栈指针，正常函数通常会按照一定规则调整它：

```asm
push rbp
mov  rbp, rsp
sub  rsp, 40h

; 函数主体

add  rsp, 40h
pop  rbp
ret
```

IDA 可以根据这些指令推断栈帧，识别局部变量、参数和返回地址。

但如果程序故意这样做：

```asm
mov rax, rsp
xor rax, 13579BDFh
sub rsp, 20h
xor rax, 13579BDFh
mov rsp, rax
```

就会让静态分析变得麻烦。这里的关键是：**RSP 的变化不再符合常规函数栈帧模式。**

**本次实验：**一个独立 ASM 样本观察，不掺杂反调试、间接跳转和其他花指令。

在 VS2022 中建立 `main.cpp` 和 `stack_obfuscation.asm`。

```cpp
#include <Windows.h>
#include <cstdio>
#include <cstdint>

extern "C" int StackCheck(uint32_t input);

int main()
{
    uint32_t input = 0;

    printf("Input number: ");

    if (scanf_s("%u", &input) != 1)
        return 0;

    int result = StackCheck(input);

    if (result)
        printf("Check passed.\n");
    else
        printf("Check failed.\n");

    return 0;
}
```

```asm
.code

PUBLIC StackCheck

StackCheck PROC

    push rbx
    mov  rbx, rsp

    sub  rsp, 20h

    mov  eax, ecx
    xor  eax, 12345678h

    mov  rsp, rbx
    pop  rbx

    test eax, eax
    sete al
    movzx eax, al

    ret

StackCheck ENDP

END
```

**分析任务：**

- 在 IDA 中观察 `StackCheck` 的栈帧识别情况。
- 在 x64dbg 中单步观察 `RSP` 的变化。
- 找出哪条指令恢复了原来的栈位置。
- 判断这段代码是否真的破坏了调用者的栈。

*正在加载中......* 😀

------

如果你在阅读时发现了任何错误，请评论或发邮件告诉我，因为错误是学习和发展的一部分！
