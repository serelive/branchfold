I didn't make myself clear. 
Distinguish two concepts: time point, time interval(or time period). 
They are like: 
time point A - time interval x - time point B - time interval y - time point C

Here, A is the start time point of time interval x, and B is the end of time interval x. Also B is the start time point of time interval y. 

The squares should be aligned to the time points, rather than the centers of the time intervals. 
In other word, aligned to the dividers of adjacent date cells, not the centers of the dates. 

Their reponsibility is to serve as place holders for the circles: 

For the circles and the line of task shown on the Gantt Chart, 
they should be like: 
left circle (time point, start date) - line (time interval) - right circle(time point, end date). 

You can design a convention to map the stored date matebase with the requirements above. For example, you can map the deadlines or the end time of a task to the end of respective time period, while map the start time of the task to the start of respective time period. 

The user can long-press the square and link it with another square to form a specified time interal for implementing the task of this row. Make it optional to show all the specified time intervals of descendent tasks on the row of a ancestor. 

The dealine of an ancestor should be visualized as the deadline of all its descendents: a extended brown bar that blocked the whole subtree in the Gantt Chart. 

The user should long press to expanding the time interval on the time axis, rather than by clicking. 