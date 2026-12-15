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

// calibration (#101): hundreds of clear / change in a row, one lost request must not stop it
describe('LedsService leds one by one', () => {
  const timeout = () => Object.assign(new Error('timeout of 4000ms exceeded'), { code: 'ECONNABORTED' });

  it('sends a lost clear again, and pauses the status check meanwhile', async () => {
    const { of, throwError } = jest.requireActual('rxjs');
    const get = jest.fn().mockReturnValueOnce(throwError(timeout)).mockReturnValueOnce(of({ data: 'Ok' }));
    const service = new LedsService({ get } as never, { get: () => '192.168.1.37' } as never);
    service.logger.warn = jest.fn();
    expect(service.directControl).toBe(false);
    await expect(service.clearStrip()).resolves.toBe('Led off');
    expect(get).toHaveBeenCalledTimes(2);
    expect(service.directControl).toBe(true);
  });

  it('sends a lost change again', async () => {
    const { of, throwError } = jest.requireActual('rxjs');
    const post = jest.fn().mockReturnValueOnce(throwError(timeout)).mockReturnValueOnce(of({ data: 'Ok' }));
    const service = new LedsService({ post } as never, { get: () => '192.168.1.37' } as never);
    service.logger.warn = jest.fn();
    await expect(service.changeStrip('12 255 255 255' as never)).resolves.toBe('Led changed');
    expect(post).toHaveBeenCalledTimes(2);
  });
});

// brightness of a slot changed with the remote slider of the tree (#98)
describe('LedsService planning', () => {
  const status = (schedule: string, scheduleOn = true) => ({ schedule, scheduleOn }) as never;
  let service: LedsService;
  beforeEach(() => {
    service = new LedsService(undefined as never, undefined as never);
    service.saveSchedule = jest.fn((s) => (service.schedule = s));
    service.schedule = { enabled: true, slots: [{ start: '17:00', end: '22:00', brightness: 80 }] };
  });

  it('takes the brightness changed on the tree', () => {
    expect(service.adoptTreeSchedule(status('1700-2200-128'))).toBe(true);
    expect(service.schedule?.slots).toEqual([{ start: '17:00', end: '22:00', brightness: 50 }]);
    expect(service.scheduleDiffers(status('1700-2200-128'))).toBe(false);
  });

  it('gives its planning back when the slots or the state differ', () => {
    expect(service.adoptTreeSchedule(status('1700-2300-128'))).toBe(false);
    expect(service.adoptTreeSchedule(status('1700-2200-128;2300-2330-50'))).toBe(false);
    expect(service.adoptTreeSchedule(status('1700-2200-128', false))).toBe(false);
    expect(service.adoptTreeSchedule(status('1700-2200-3'))).toBe(false);
    expect(service.saveSchedule).not.toHaveBeenCalled();
  });

  it('gives its planning back while it has not reached the tree', async () => {
    jest.spyOn(service as never, 'liveCall' as never).mockRejectedValue(new Error('timeout') as never);
    await expect(service.sendScheduleToTree()).rejects.toThrow('timeout');
    expect(service.adoptTreeSchedule(status('1700-2200-128'))).toBe(false);
  });
});
