# 为什么你打断了 AI，它却还在继续说话？

我问语音助手「深圳明天天气怎么样？」它刚说出「深圳明天」，我就插了一句「等等，我问的是广州」。接下来听到的却是「多云，广州明天，有阵雨，晴朗」。

<!-- player -->

广州到底下不下雨？我把每段声音标上所属的轮次，才看清「有阵雨」来自上一轮。它到达手机的时间比「广州明天」早，解码完成的时间却更晚。

<!-- 00:25 -->

## 打断时，三段声音走到了哪里？

我用文字分片模拟语音流，把深圳这轮记作 07。打断发生时，三段音频分别处在三个位置。

- `07-A`「深圳明天」正在播放。
- `07-B`「多云」已经解码，留在应用的待播队列里。
- `07-C`「有阵雨」已经交给解码器，结果还没回来。

调用 [AbortController.abort()](https://developer.mozilla.org/en-US/docs/Web/API/AbortController/abort) 可以取消绑定了这个信号的请求和响应流。可这三段数据都已经收到了。即使我再停掉播放器、清空数组，等 `07-C` 解码完成，回调仍然能往空数组里写入数据。

我给播放器定的规则是，**从打断生效的那一刻起，旧轮次的分片就不能再开始播放。** 这条规则也适用于那些无法取消的异步任务。

试着点一下「播放」，在「深圳明天」还没说完时点「改问广州」。再点「回调迟到」，看看两边各自怎么处理刚刚解码完的 `07-C`。

<!-- lab 03:07 -->

两边都取消了请求。左边的「有阵雨」进了队列，右边却能把它丢掉。播放器怎么知道它属于上一个问题？

<!-- 01:38 -->

## 在请求开始时记住轮次

我在每个会话里维护一个递增的 `epoch`。每轮开始时只读一次，之后由这一轮的回调共享。下面用 `receive` 代表网络订阅，省略错误处理。这里假设每段数据都能独立解码。

```ts
let epoch = 7
let controller = new AbortController()
const queue: { id: number; audio: AudioBuffer }[] = []

function startTurn() {
  const id = epoch
  receive(controller.signal, async (bytes: ArrayBuffer) => {
    const audio = await decode(bytes)
    if (id !== epoch) return
    queue.push({ id, audio })
    playNext()
  })
}
```

如果把 `const id = epoch` 移到 `await` 后面，「有阵雨」就会读到广州的 08 号，顺利通过检查。这里要比较的两个值，一个描述分片来自哪一轮，另一个描述现在允许哪一轮发声。

轮次只解决跨轮混播。同一轮如果并行解码，还要按协议里的分片序号恢复播放顺序。

<!-- 01:58 -->

## 停掉已经交给播放器的声音

我把本地打断操作放在同一个同步函数里。先让旧回调失效，再取消接收、停播、清队列。开始下一轮前创建新的控制器。

```ts
function interrupt() {
  epoch++
  controller.abort()
  player.stop()
  queue.length = 0
}

function switchTurn() {
  interrupt()
  controller = new AbortController()
  startTurn()
}
```

这里的 `player.stop()` 是应用封装。用 Web Audio 提前安排播放时，我会保留所有已调用 `start(when)` 的音源，打断时逐个调用 [stop()](https://developer.mozilla.org/en-US/docs/Web/API/AudioScheduledSourceNode/stop)，包括还没到播放时间的音源。已经送进设备缓冲区的一小段尾音仍可能被听见。

还有个容易漏掉的竞争条件。旧音源停止后，它的结束事件可能等到新音源开始播放才触发。下面是单音源串行播放器里的两处检查。

```ts
function playNext() {
  while (!player.current && queue.length) {
    const clip = queue.shift()!
    if (clip.id !== epoch) continue
    player.play(clip.audio)
  }
}

function onEnded(source: AudioBufferSourceNode) {
  if (player.current !== source) return
  player.current = null
  playNext()
}
```

播放器在启动音源时记录它的对象引用，并把这个引用交给对应的结束回调。结束回调只有在自己仍是当前音源时才清理状态。这样，旧回调迟到或重复触发，都不会误停新回复或多取一段声音。

<!-- 04:13 -->

## 让旧回调在第 4.20 秒返回

回到[上面的实验](#lab)，点「自动演示」，打断时间会固定在 **2.40 秒**。到 3.05 秒，「广州明天」准备好了。只取消请求的那组还在播「深圳明天」，新分片得排队。完整打断的那组已经开始播广州的回复。

到 **4.20 秒**，我才让两组的 `07-C` 解码完成。此时最有用的断言是检查播放记录。即使最后两组的队列都会变空，左边仍然播出了「有阵雨」。右边从打断起只应出现 `08-A` 和 `08-B`。

配套测试还检查了六种打断时机，用同样的规则验证每一步。这个测试能复现回调顺序，设备上的实际停播延迟还得用真机测量。

<!-- 03:27 -->

## 客户端停了，服务端呢？

断开接收后，模型可能还在生成。如果协议支持按回复取消，我会保存服务端分配的旧回复 ID，发出对应的取消指令。本地轮次只在当前会话里有意义，不能直接拿它替代服务端 ID。需要同步对话历史时，还得区分已经生成的内容和用户实际听到的内容。

<!-- 03:47 -->

## 面试时怎么回答？

> 用户插话时，我先更新轮次，立即取消旧请求、停掉音源并清空待播队列。每轮开始就记住自己的编号，解码回来和播放前各核对一次。旧任务可以晚到，但不能再发声。服务端支持取消的话，我会按旧回复 ID 通知它停止生成，本地停播不用等它确认。
