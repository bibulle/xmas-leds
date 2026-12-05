import { HttpException } from '@nestjs/common';
import { LedsService } from './leds.service';

// only the robustness helpers (#35): no HTTP here
describe('LedsService robustness', () => {
  const service = new LedsService(undefined as never, undefined as never);
  service.logger.warn = jest.fn();

  it('retries when the tree does not answer, then succeeds', async () => {
    const action = jest.fn().mockRejectedValueOnce(new Error('timeout of 4000ms exceeded')).mockResolvedValueOnce('ok');
    await expect(service.withRetry('test', action)).resolves.toBe('ok');
    expect(action).toHaveBeenCalledTimes(2);
  });

  it('gives up after the last attempt', async () => {
    const action = jest.fn().mockRejectedValue(new Error('ECONNRESET'));
    await expect(service.withRetry('test', action, 2)).rejects.toThrow('ECONNRESET');
    expect(action).toHaveBeenCalledTimes(2);
  });

  it('does not retry when the tree answered an error', async () => {
    const error = Object.assign(new Error('Request failed'), { response: { status: 500, data: { error: { code: 500, message: 'not enough space' } } } });
    const action = jest.fn().mockRejectedValue(error);
    await expect(service.withRetry('test', action)).rejects.toBe(error);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('does not retry an HttpException', async () => {
    const action = jest.fn().mockRejectedValue(new HttpException('Animation introuvable', 404));
    await expect(service.withRetry('test', action)).rejects.toThrow('Animation introuvable');
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('counts the transfers in progress', async () => {
    expect(service.transferring).toBe(false);
    const done = service.duringTransfer(async () => expect(service.transferring).toBe(true));
    await done;
    expect(service.transferring).toBe(false);
    await expect(service.duringTransfer(() => Promise.reject(new Error('ko')))).rejects.toThrow('ko');
    expect(service.transferring).toBe(false);
  });

  it('gives readable error messages', () => {
    expect(LedsService.treeErrorMessage({ response: { status: 500, data: { error: { message: 'not enough space' } } } })).toBe('not enough space');
    expect(LedsService.treeErrorMessage({ response: { status: 502, data: {} } })).toBe('HTTP 502');
    expect(LedsService.treeErrorMessage({ code: 'ECONNABORTED', message: 'timeout of 120000ms exceeded' })).toBe('the tree does not answer (timeout)');
    expect(LedsService.treeErrorMessage(new Error('ECONNREFUSED'))).toBe('ECONNREFUSED');
  });
});
